import { useMemo } from "react"
import _ from "lodash"
import { Text } from "@visx/text"

const FONT_SIZE = 11
const CHAR_WIDTH = FONT_SIZE * 0.55
const MAX_CHARS = 30
const PADDING = 4
const HASH_CELL_SIZE = 20

function truncateText(text) {
    return text.length > MAX_CHARS ? text.slice(0, MAX_CHARS - 1) + "…" : text
}

function buildSpatialHash(points, cellSize) {
    const hash = new Map()
    points.forEach(p => {
        const key = `${Math.floor(p.x / cellSize)}:${Math.floor(p.y / cellSize)}`
        if (!hash.has(key)) hash.set(key, [])
        hash.get(key).push(p)
    })
    return hash
}

function countPointsInBox(hash, box) {
    let count = 0
    const minCx = Math.floor(box.x0 / HASH_CELL_SIZE)
    const maxCx = Math.floor(box.x1 / HASH_CELL_SIZE)
    const minCy = Math.floor(box.y0 / HASH_CELL_SIZE)
    const maxCy = Math.floor(box.y1 / HASH_CELL_SIZE)
    for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cy = minCy; cy <= maxCy; cy++) {
            const cellPoints = hash.get(`${cx}:${cy}`)
            if (!cellPoints) continue
            for (const p of cellPoints) {
                if (p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1) count += 1
            }
        }
    }
    return count
}

function boxesOverlap(a, b) {
    return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
}

/**
 * Computes background label positions for the annotation (e.g. pathway) nodes
 * of a network chart. Labels are placed radially outward from the layout
 * center, just past the annotation's own cluster, because the clustered
 * layout separates the clusters angularly - the outward region is the area
 * with the least node overlap. If that region is occupied, a greedy candidate
 * search around the node picks the position with the fewest collisions with
 * placed labels and nodes.
 */
export function computeBackgroundLabelPositions({ data, linkIdcs, xScale, yScale, xaxisName, yaxisName }) {
    if (!_.isArray(data) || !_.isFunction(xScale) || !_.isFunction(yScale)) return []
    const annotationEntries = []
    data.forEach((node, idx) => {
        if (node?.type === "annotation" && _.isString(node.text) && node.text.length > 0) {
            annotationEntries.push({ idx, node, text: truncateText(node.text) })
        }
    })
    if (annotationEntries.length === 0) return []

    const pixelPoints = data
        .filter(n => _.isNumber(n?.[xaxisName]) && _.isNumber(n?.[yaxisName]))
        .map(n => ({ x: xScale(n[xaxisName]), y: yScale(n[yaxisName]) }))
    const spatialHash = buildSpatialHash(pixelPoints)

    const linksByNode = new Map()
    const links = _.isArray(linkIdcs) ? linkIdcs : []
    links.forEach(([a, b]) => {
        if (!linksByNode.has(a)) linksByNode.set(a, [])
        if (!linksByNode.has(b)) linksByNode.set(b, [])
        linksByNode.get(a).push(b)
        linksByNode.get(b).push(a)
    })

    const centroid = annotationEntries.reduce((acc, entry) => ({
        x: acc.x + xScale(entry.node[xaxisName]),
        y: acc.y + yScale(entry.node[yaxisName]),
    }), { x: 0, y: 0 })
    centroid.x /= annotationEntries.length
    centroid.y /= annotationEntries.length

    // largest clusters first - they get the best (radial) positions
    const sorted = [...annotationEntries].sort(
        (a, b) => (linksByNode.get(b.idx)?.length ?? 0) - (linksByNode.get(a.idx)?.length ?? 0)
    )

    const placedBoxes = []
    const positions = []
    for (const entry of sorted) {
        const nx = xScale(entry.node[xaxisName])
        const ny = yScale(entry.node[yaxisName])
        let dx = nx - centroid.x
        let dy = ny - centroid.y
        let len = Math.sqrt(dx * dx + dy * dy)
        if (len < 1) {
            dx = 1
            dy = 0
            len = 1
        }
        dx /= len
        dy /= len

        // radial reach: the outermost linked protein roughly along the outward direction
        let reach = 0
        const linked = linksByNode.get(entry.idx) ?? []
        linked.forEach(idx => {
            const other = data[idx]
            if (!other || !_.isNumber(other?.[xaxisName]) || !_.isNumber(other?.[yaxisName])) return
            const px = xScale(other[xaxisName]) - nx
            const py = yScale(other[yaxisName]) - ny
            const along = px * dx + py * dy
            const across = Math.abs(-px * dy + py * dx)
            if (along > 0 && across < Math.abs(along)) reach = Math.max(reach, along)
        })

        const width = entry.text.length * CHAR_WIDTH + 2 * PADDING
        const height = FONT_SIZE + 2 * PADDING
        const makeBox = (x, y, anchor) => anchor === "end"
            ? { x0: x - width, x1: x, y0: y - height, y1: y + PADDING }
            : { x0: x, x1: x + width, y0: y - height, y1: y + PADDING }

        const candidates = []
        candidates.push({ x: nx + dx * (reach + 14), y: ny + dy * (reach + 14), anchor: dx >= 0 ? "start" : "end", order: 0 })
        for (const distMult of [1.2, 1.8, 2.6]) {
            for (let angle = 0; angle < 8; angle++) {
                const angleRad = (angle / 8) * 2 * Math.PI
                const cdx = Math.cos(angleRad)
                const cdy = Math.sin(angleRad)
                candidates.push({
                    x: nx + cdx * (reach + 14) * distMult,
                    y: ny + cdy * (reach + 14) * distMult,
                    anchor: cdx >= 0 ? "start" : "end",
                    order: 1 + angle + distMult * 8,
                })
            }
        }

        let best = null
        for (const candidate of candidates) {
            const box = makeBox(candidate.x, candidate.y, candidate.anchor)
            const overlapsPlaced = placedBoxes.some(pb => boxesOverlap(box, pb))
            const score = (overlapsPlaced ? 1000 : 0) + countPointsInBox(spatialHash, box) * 10 + candidate.order
            if (best === null || score < best.score) best = { score, candidate, box }
            if (score === candidate.order) break
        }

        placedBoxes.push(best.box)
        positions.push({ idx: entry.idx, text: entry.text, x: best.candidate.x, y: best.candidate.y, textAnchor: best.candidate.anchor })
    }
    return positions
}

/**
 * Renders the pathway (annotation node) names as a background layer behind the
 * network points. The positions only recompute when the data or the visible
 * domain changes - hovering does not trigger a recomputation.
 */
export function NetworkBackgroundLabels({ data, linkIdcs, xScale, yScale, xaxisName, yaxisName }) {
    const domainKey = `${xScale.domain().join(",")}|${yScale.domain().join(",")}`
    const positions = useMemo(
        () => computeBackgroundLabelPositions({ data, linkIdcs, xScale, yScale, xaxisName, yaxisName }),
        [data, linkIdcs, xaxisName, yaxisName, domainKey]
    )
    if (positions.length === 0) return null
    return (
        <g>
            {positions.map(({ idx, text, x, y, textAnchor }) => (
                <Text
                    key={idx}
                    x={x}
                    y={y}
                    fontSize={FONT_SIZE}
                    fill="#8a8f98"
                    textAnchor={textAnchor}
                    verticalAnchor="middle"
                    stroke="#ffffff"
                    strokeWidth={2}
                    paintOrder="stroke"
                    style={{ pointerEvents: "none" }}
                >
                    {text}
                </Text>
            ))}
        </g>
    )
}
