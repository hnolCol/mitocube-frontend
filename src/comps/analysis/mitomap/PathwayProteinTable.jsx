import { useMemo } from "react"
import _ from "lodash"
import { HTMLTable } from "@blueprintjs/core"
import { Protein } from "@/comps/core/base/protein/Protein"

/**
 * Table of the proteins of the selected pathway (annotation node) of the
 * mitomap network. Shown to the right of the network chart when a pathway
 * node is clicked; clicking the node again (or the close button) hides it.
 */
export function PathwayProteinTable({
    pathwayTag,
    pathwayText,
    proteinTags,
    log2FCByTag = {},
    log2FCFieldName,
    onClose,
}) {
    const rows = useMemo(() => {
        const rows = (_.isArray(proteinTags) ? proteinTags : []).map(tag => ({
            tag,
            log2FC: _.isNumber(log2FCByTag?.[tag]) ? log2FCByTag[tag] : undefined,
        }))
        return _.isString(log2FCFieldName)
            ? [...rows].sort((a, b) => Math.abs(b.log2FC ?? -Infinity) - Math.abs(a.log2FC ?? -Infinity))
            : rows
    }, [proteinTags, log2FCByTag, log2FCFieldName])

    return (
        <div
            className="padding--medium"
            style={{
                width: 380,
                minWidth: 380,
                borderLeft: "1px solid #e5e7eb",
                height: "90vh",
                overflowY: "auto",
                flexShrink: 0,
            }}
        >
            <div className="flex justify--space-between align-items--center" style={{ marginBottom: "0.5rem" }}>
                <h4 className="margin--none-reset">{pathwayText ?? pathwayTag}</h4>
                <button className="basic-button" onClick={onClose}>✕</button>
            </div>
            <div className="font-size--small" style={{ marginBottom: "0.5rem" }}>
                {rows.length} proteins{log2FCFieldName ? ` - sorted by |${log2FCFieldName}|` : ""}
            </div>
            <HTMLTable condensed={true} striped={true} style={{ width: "100%" }}>
                <thead>
                    <tr>
                        <th>Gene</th>
                        {log2FCFieldName ? <th>{log2FCFieldName}</th> : null}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ tag, log2FC }) => (
                        <tr key={tag}>
                            <td><Protein tag={tag} minimal={true} showFavorite={false} /></td>
                            {log2FCFieldName ? (
                                <td style={{ color: _.isNumber(log2FC) ? (log2FC > 0 ? "#ae0000" : "#095786") : undefined }}>
                                    {_.isNumber(log2FC) ? _.round(log2FC, 2) : "-"}
                                </td>
                            ) : null}
                        </tr>
                    ))}
                </tbody>
            </HTMLTable>
        </div>
    )
}
