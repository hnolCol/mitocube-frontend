import { useMemo, useState } from "react"
import _ from "lodash"
import { HTMLTable, InputGroup } from "@blueprintjs/core"
import { useNavigate } from "react-router"

const PAGE_SIZE = 50

function displayName(proteinTagMap, tag) {
    const mapped = proteinTagMap instanceof Map ? proteinTagMap.get(tag) : undefined
    return _.isObject(mapped) && _.isString(mapped.text) && mapped.text.length > 0 ? mapped.text : tag
}

function formatLog2FC(value) {
    return _.isNumber(value) ? value.toFixed(2) : "-"
}

function formatFoldChange(log2fc) {
    if (!_.isNumber(log2fc)) return "-"
    const fc = Math.pow(2, log2fc)
    return fc >= 100 ? fc.toFixed(0) : fc >= 10 ? fc.toFixed(1) : fc.toFixed(2)
}

function SortableTh({ sortKey, sortState, onSortChange, children }) {
    const isActive = sortState.key === sortKey
    const nextOrder = isActive && sortState.order === "desc" ? "asc" : "desc"
    return (
        <th
            style={{ cursor: "pointer", userSelect: "none" }}
            onClick={() => onSortChange({ key: sortKey, order: nextOrder })}
        >
            {children}{isActive ? (sortState.order === "desc" ? " \u25bc" : " \u25b2") : ""}
        </th>
    )
}

/**
 * Table of the proteins of the selected pathway (annotation node) of the
 * mitomap network, styled like the volcano significant protein list.
 * Shown to the right of the network chart when a pathway node is clicked;
 * clicking the node again (or the close button) hides it. Rows can be
 * hovered to highlight the protein in the network.
 */
export function PathwayProteinTable({
    pathwayTag,
    pathwayText,
    proteinTags,
    proteinTagMap,
    log2FCByTag = {},
    log2FCFieldName,
    onClose,
    onProteinHover,
}) {
    const navigate = useNavigate()
    const [searchString, setSearchString] = useState("")
    const [sortState, setSortState] = useState({ key: "log2FC", order: "desc" })
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
    const [hoveredRowTag, setHoveredRowTag] = useState(undefined)

    const rows = useMemo(() => {
        let rows = (_.isArray(proteinTags) ? proteinTags : []).map(tag => ({
            tag,
            name: displayName(proteinTagMap, tag),
            log2FC: _.isNumber(log2FCByTag?.[tag]) ? log2FCByTag[tag] : undefined,
        }))
        const query = searchString.trim().toLowerCase()
        if (query.length > 0) {
            rows = rows.filter(row => row.tag.toLowerCase().includes(query) || row.name.toLowerCase().includes(query))
        }
        if (_.isString(sortState.key)) {
            const factor = sortState.order === "asc" ? 1 : -1
            rows = [...rows].sort((a, b) => {
                if (sortState.key === "name") {
                    return a.name.toLowerCase() < b.name.toLowerCase() ? -factor : factor
                }
                return ((a.log2FC ?? -Infinity) - (b.log2FC ?? -Infinity)) * factor
            })
        }
        return rows
    }, [proteinTags, proteinTagMap, log2FCByTag, searchString, sortState])

    const visibleRows = useMemo(() => rows.slice(0, visibleCount), [rows, visibleCount])

    const handleExport = () => {
        const header = ["Protein", "Tag", log2FCFieldName ? `log2FC (${log2FCFieldName})` : "log2FC", "Fold change"]
        const lines = [header.join("\t")]
        rows.forEach(row => {
            lines.push([`"${row.name}"`, row.tag, formatLog2FC(row.log2FC), formatFoldChange(row.log2FC)].join("\t"))
        })
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" })
        const url = URL.createObjectURL(blob)
        const link = document.createElement("a")
        link.href = url
        link.download = `pathway-proteins-${pathwayTag}.csv`
        link.click()
        URL.revokeObjectURL(url)
    }

    const handleRowHover = (tag) => {
        if (!_.isFunction(onProteinHover)) return
        onProteinHover(tag)
    }

    return (
        <div
            className="padding--medium"
            style={{
                width: 420,
                minWidth: 420,
                borderLeft: "1px solid #e5e7eb",
                height: "90vh",
                overflowY: "auto",
                flexShrink: 0,
            }}
        >
            <div className="flex justify--space-between align-items--center" style={{ marginBottom: "0.5rem" }}>
                <h4 className="margin--none-reset">{pathwayText ?? pathwayTag}</h4>
                <button className="basic-button--small" onClick={onClose}>✕</button>
            </div>
            <div className="flex center-items margin-bottom--little" style={{ gap: "0.3rem" }}>
                <InputGroup
                    style={{ flex: 1 }}
                    small={true}
                    leftIcon="search"
                    placeholder="Filter proteins by gene name or tag..."
                    value={searchString}
                    onChange={e => setSearchString(e.target.value)} />
                <button
                    className="basic-button--small"
                    disabled={rows.length === 0}
                    onClick={handleExport}>
                    Export CSV
                </button>
            </div>
            <div style={{ overflowX: "auto" }}>
                <HTMLTable compact={true} striped={true} style={{ width: "100%" }}>
                    <thead style={{ position: "sticky", top: 0, backgroundColor: "#ffffff", zIndex: 1, boxShadow: "0 1px 0 rgba(0,0,0,0.2)" }}>
                        <tr>
                            <SortableTh sortKey="name" sortState={sortState} onSortChange={setSortState}>Protein</SortableTh>
                            {log2FCFieldName ? <SortableTh sortKey="log2FC" sortState={sortState} onSortChange={setSortState}>{log2FCFieldName}</SortableTh> : null}
                            {log2FCFieldName ? <th>Fold change</th> : null}
                        </tr>
                    </thead>
                    <tbody>
                        {visibleRows.map(({ tag, name, log2FC }) => (
                            <tr
                                key={tag}
                                style={{ backgroundColor: hoveredRowTag === tag ? "#eef3f8" : undefined, cursor: "pointer" }}
                                onMouseEnter={() => {
                                    setHoveredRowTag(tag)
                                    handleRowHover(tag)
                                }}
                                onMouseLeave={() => {
                                    setHoveredRowTag(undefined)
                                    handleRowHover(undefined)
                                }}
                            >
                                <td>
                                    <span
                                        style={{ cursor: "pointer", textDecoration: "underline" }}
                                        onClick={() => navigate(`/protein/${tag}`)}
                                    >
                                        {name}
                                    </span>
                                </td>
                                {log2FCFieldName ? (
                                    <td style={{ color: _.isNumber(log2FC) ? (log2FC > 0 ? "#ae0000" : "#095786") : undefined }}>
                                        {formatLog2FC(log2FC)}
                                    </td>
                                ) : null}
                                {log2FCFieldName ? <td>{formatFoldChange(log2FC)}</td> : null}
                            </tr>
                        ))}
                    </tbody>
                </HTMLTable>
            </div>
            {visibleCount < rows.length
                ? <button
                    className="basic-button--small margin-top--little"
                    onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)}>
                    Show more ({Math.min(visibleCount, rows.length)} of {rows.length})
                </button>
                : <span className="font-size--smallest">
                    {rows.length < (_.isArray(proteinTags) ? proteinTags.length : 0)
                        ? `Showing ${rows.length} of ${proteinTags.length} proteins (filtered).`
                        : `Showing all ${rows.length} proteins.`}
                </span>}
        </div>
    )
}
