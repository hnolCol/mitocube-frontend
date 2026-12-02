import { useEffect, useMemo, useRef, useState } from "react"
import PropTypes from "prop-types"
import _ from "lodash"
import { Card, Spinner, Callout } from "@blueprintjs/core"
import { api } from "@/api"
import { usePrefetchSampleStateTexts } from "@/api/orchestrated/states"
import { titleFormat } from "@/services/format/string"

const ARRIVAL_LABEL = "Arrival"
const ARRIVAL_COLOR = "#9e9e9e"
const NODE_WIDTH = 14
const NODE_GAP = 24
const MAX_NODE_HEIGHT = 220
const LINK_OPACITY = 0.35
const LINK_HOVER_OPACITY = 0.6
const MIN_LABEL_LINK_WIDTH = 10

/**
 * Facility-wide processing flow diagram (alluvial/Sankey) of the sample processing
 * states, built with visx primitives:
 * - one column per processing state (in prep order) plus a virtual "Arrival" node
 *   as the leftmost source (the first recorded state of every sample),
 * - one ribbon per state transition, its width proportional to the number of samples
 *   that made the transition (backward ribbons e.g. from a re-digest are drawn as
 *   loops back to an earlier column),
 * - the median time the samples spent in the source state is labeled on wide ribbons
 *   and shown with min/max on hover.
 * @param {Object} props
 * @param {Number} props.userRole - The role of the user (curator gate is handled by the
 * parent view; the endpoint is curator-only).
 * @returns {JSX.Element} The processing flow diagram.
 */
export function ProcessingStateSankey() {

    const { data, isLoading, isError, error } = api.samples.processingStates.useGetSampleProcessingFlows({}, { staleTime: 0 })

    const links = useMemo(() => (_.isArray(data?.links) ? data.links : [])
        .map((link) => ({
            ...link,
            from_state_tag: _.isNull(link.from_state_tag) ? "arrival" : _.toNumber(link.from_state_tag),
            to_state_tag: _.toNumber(link.to_state_tag)
        }))
        .filter((link) => _.isFinite(link.samples) && link.samples > 0), [data])

    const state_tags = useMemo(() => _.uniq(_.flatMap(links, (link) => [link.from_state_tag, link.to_state_tag]))
        .filter((tag) => tag !== "arrival")
        .sort((a, b) => a - b), [links])
    const { isReady, nameOf, colorOf } = usePrefetchSampleStateTexts(state_tags)

    const [chartAreaWidth, setChartAreaWidth] = useState(null)
    const chartAreaRef = useRef(null)

    useEffect(() => {
        const el = chartAreaRef.current
        if (!el || typeof ResizeObserver === "undefined") return
        const update = () => setChartAreaWidth(el.clientWidth)
        update()
        const observer = new ResizeObserver(update)
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    const chartWidth = Math.max(chartAreaWidth || 900, 600)
    const height = 420

    // node keys in column order: the virtual arrival node first, then the states in
    // prep order (only states that actually occur in the flows)
    const nodeKeys = useMemo(() => ["arrival", ...state_tags], [state_tags])
    const labelOf = (key) => key === "arrival" ? ARRIVAL_LABEL : titleFormat(nameOf(key) || `State ${key}`)
    const colorOfNode = (key) => key === "arrival" ? ARRIVAL_COLOR : colorOf(key)

    const layout = useMemo(() => {
        const numberColumnGaps = Math.max(nodeKeys.length - 1, 1)
        const columnWidth = (chartWidth - NODE_WIDTH) / numberColumnGaps
        const incoming = {}
        const outgoing = {}
        links.forEach((link) => {
            outgoing[link.from_state_tag] = (outgoing[link.from_state_tag] || 0) + link.samples
            incoming[link.to_state_tag] = (incoming[link.to_state_tag] || 0) + link.samples
        })
        const totalOf = (key) => Math.max(outgoing[key] || 0, incoming[key] || 0)
        const maxTotal = _.max(_.map(nodeKeys, totalOf)) || 1
        const scale = maxTotal > 0 ? MAX_NODE_HEIGHT / maxTotal : 1
        const nodes = {}
        nodeKeys.forEach((key, idx) => {
            const total = totalOf(key)
            const nodeHeight = Math.max(total * scale, 4)
            nodes[key] = {
                key,
                x: idx * columnWidth,
                width: NODE_WIDTH,
                height: nodeHeight,
                y: (height - nodeHeight) / 2,
                total,
                inOffset: 0,
                outOffset: 0
            }
        })
        // stack the ribbons on the node edges: outgoing on the right edge, incoming on
        // the left edge, ordered by the target/source state so the diagram stays tidy
        const sortedLinks = _.sortBy(links, [(l) => nodeKeys.indexOf(l.to_state_tag), (l) => nodeKeys.indexOf(l.from_state_tag)])
        const bands = sortedLinks.map((link) => {
            const source = nodes[link.from_state_tag]
            const target = nodes[link.to_state_tag]
            const linkHeight = Math.max(link.samples * scale, 1)
            const band = {
                link,
                sx: source.x + source.width,
                sy0: source.y + source.outOffset,
                tx: target.x,
                ty0: target.y + target.inOffset,
                height: linkHeight
            }
            source.outOffset += linkHeight
            target.inOffset += linkHeight
            return band
        })
        return { nodes: _.values(nodes), bands, scale }
    }, [links, nodeKeys, chartWidth, height])

    const [hovered, setHovered] = useState(null)

    const linkPath = (band) => {
        const { sx, sy0, tx, ty0, height: linkHeight } = band
        const sy1 = sy0 + linkHeight
        const ty1 = ty0 + linkHeight
        const dx = Math.max((tx - sx) / 2, 20)
        return `M ${sx},${sy0} C ${sx + dx},${sy0} ${tx - dx},${ty0} ${tx},${ty0} `
            + `L ${tx},${ty1} C ${tx - dx},${ty1} ${sx + dx},${sy1} ${sx},${sy1} Z`
    }

    return <div ref={chartAreaRef}>
        <h4>Processing flows (all samples)</h4>
        <p>
            Flow diagram of the sample processing states across all submissions. The ribbon width is the number of
            samples that made the transition, the label is the median time the samples spent in the source state.
            Backward ribbons are re-work (e.g. a re-digest); the dashed leftmost ribbons are the states in which
            the samples arrived at the facility. Hover a ribbon for the exact numbers.
        </p>
        {isLoading ? <Spinner /> : null}
        {isError ? <Callout intent="danger" title="Could not load the processing flows">{_.get(error, "message", "")}</Callout> : null}
        {!isLoading && !isError && (!_.isArray(data?.links) || links.length === 0) ? (
            <p>No sample processing states recorded yet.</p>
        ) : null}
        {isReady && links.length > 0 ? (
            <Card style={{ padding: "0.5rem", position: "relative" }}>
                <svg width={chartWidth} height={height} style={{ display: "block", maxWidth: "100%" }}>
                    {layout.bands.map((band, idx) => {
                        const isArrival = band.link.from_state_tag === "arrival"
                        const color = colorOfNode(band.link.to_state_tag)
                        const isHovered = hovered === idx
                        return <g key={`flow-link-${idx}`}
                            onMouseEnter={() => setHovered(idx)}
                            onMouseLeave={() => setHovered(null)}
                            style={{ cursor: "pointer" }}>
                            <path
                                d={linkPath(band)}
                                fill={isArrival ? "none" : color}
                                stroke={isArrival ? color : "none"}
                                strokeWidth={isArrival ? 1.5 : 0}
                                strokeDasharray={isArrival ? "6 4" : undefined}
                                opacity={hovered === null || isHovered ? (isArrival ? LINK_HOVER_OPACITY : LINK_OPACITY) : 0.12}
                            />
                            {band.height >= MIN_LABEL_LINK_WIDTH && !isArrival ? (
                                <text
                                    x={(band.sx + band.tx) / 2}
                                    y={(band.sy0 + band.ty0) / 2 + band.height / 2}
                                    textAnchor="middle"
                                    fontSize={11}
                                    fill={"#333333"}
                                    pointerEvents={"none"}
                                >
                                    {`${band.link.samples}× · ${band.link.median_days} d`}
                                </text>
                            ) : null}
                        </g>
                    })}
                    {layout.nodes.map((node) => (
                        <g key={`flow-node-${node.key}`}>
                            <rect
                                x={node.x} y={node.y} width={node.width} height={node.height}
                                rx={4} fill={colorOfNode(node.key)}
                            />
                            <text
                                x={node.x + node.width / 2}
                                y={node.y - 8}
                                textAnchor="middle"
                                fontSize={12}
                                fontWeight={600}
                                fill={"#333333"}
                            >
                                {labelOf(node.key)}
                            </text>
                            <text
                                x={node.x + node.width / 2}
                                y={node.y + node.height + 14}
                                textAnchor="middle"
                                fontSize={11}
                                fill={"#666666"}
                            >
                                {`${node.total} sample${node.total === 1 ? "" : "s"}`}
                            </text>
                        </g>
                    ))}
                </svg>
                {hovered !== null && layout.bands[hovered] ? (
                    <div style={{
                        position: "absolute",
                        left: Math.min((layout.bands[hovered].sx + layout.bands[hovered].tx) / 2 + 20, chartWidth - 240),
                        top: 8,
                        background: "#ffffff",
                        borderRadius: "3px",
                        padding: "0.5rem 0.75rem",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                        fontSize: "0.8rem",
                        pointerEvents: "none",
                        minWidth: "220px"
                    }}>
                        <div style={{ fontWeight: 600 }}>
                            {labelOf(layout.bands[hovered].link.from_state_tag)} → {labelOf(layout.bands[hovered].link.to_state_tag)}
                        </div>
                        <div>{layout.bands[hovered].link.samples} sample{layout.bands[hovered].link.samples === 1 ? "" : "s"}</div>
                        {_.isNumber(layout.bands[hovered].link.median_days) ? (
                            <div style={{ color: "#666666" }}>
                                {`median ${layout.bands[hovered].link.median_days} d (${layout.bands[hovered].link.min_days} - ${layout.bands[hovered].link.max_days})`}
                            </div>
                        ) : (
                            <div style={{ color: "#666666" }}>arrival at the facility</div>
                        )}
                    </div>
                ) : null}
            </Card>
        ) : null}
    </div>
}

ProcessingStateSankey.propTypes = {
    userRole: PropTypes.number
}
