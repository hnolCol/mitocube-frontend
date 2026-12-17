import { useMemo } from "react";
import { Checkbox, HTMLTable, Tag } from "@blueprintjs/core";
import { useQueryClient } from "@tanstack/react-query";
import _ from "lodash";
import { api } from "@/api";
import { Attribute } from "../../core/base/attributes/Attribute";
import { SampleProcessingStateChip, SampleProcessingStateChipWithMenu } from "./SampleProcessingState";

const FIXED_COLUMNS = ["sample_name", "sample_tag", "replicate", "genotype"]

/**
 * Compact table view of the submission samples. One row per sample with name, tag,
 * replicate indicator, genotype, condition applications per attribute, the processing
 * state and the exclude/lost controls.
 * @param {Object} props
 * @param {String} props.submission_tag - The tag of the submission.
 * @param {Object[]} props.samplesFull - The full sample information of the submission (excluded/lost/replicate).
 * @param {Boolean} props.selectable - If curator row selection for bulk processing state updates is enabled.
 * @param {String[]} props.selectedSampleTags - The currently selected sample tags.
 * @param {Function} props.onToggleSelectSample - Called with a sample tag when its selection is toggled.
 * @returns {JSX.Element} The SamplesTable component.
 */
export function SamplesTable({ submission_tag, samplesFull, selectable = false, selectedSampleTags = [], onToggleSelectSample = undefined, allowStateChange = false }) {
    const queryClient = useQueryClient();
    const { data: exportData, isLoading } = api.samples.core.useGetSamplesExport({ tag: submission_tag }, { staleTime: 0 });

    const invalidateSampleQueries = (sample_tag) => {
        queryClient.invalidateQueries({ queryKey: ["getSampleInfo", sample_tag] });
        queryClient.invalidateQueries({ queryKey: ["getSubmissionSamplesFull", submission_tag] });
        queryClient.invalidateQueries({ queryKey: ["getSamplesExport", submission_tag] });
    }

    const { mutate: setSampleExcluded } = api.samples.core.useSetSampleExcluded({
        onSuccess: (res, vars) => invalidateSampleQueries(vars.tag)
    });

    const { mutate: setSampleLost } = api.samples.core.useSetSampleLost({
        onSuccess: (res, vars) => {
            invalidateSampleQueries(vars.tag)
            queryClient.invalidateQueries({ queryKey: ["getSubmissionSampleProteinGroupCount", submission_tag] })
        }
    });

    const fullByTag = useMemo(() => new Map((_.isArray(samplesFull) ? samplesFull : []).map((s) => [s.tag, s])), [samplesFull])

    const rows = useMemo(() => (_.isArray(exportData) ? exportData : []), [exportData])

    const attributeColumns = useMemo(() => {
        if (rows.length === 0) return []
        return _.uniq(rows.flatMap((row) => Object.keys(row))).filter((col) => !FIXED_COLUMNS.includes(col))
    }, [rows])

    return (
        <div style={{ width: "95%", overflowX: "auto", maxHeight: "85vh", overflowY: "scroll", paddingBottom: "8rem" }}>
            <HTMLTable compact striped interaction style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0 }}>
                <thead style={{ position: "sticky", top: 0, zIndex: 1 }}>
                    <tr style={{ backgroundColor: "#ffffff", boxShadow: "0 1px 0 #dddddd" }}>
                        {selectable ? <th style={{ backgroundColor: "#ffffff" }}>Select</th> : null}
                        <th style={{ backgroundColor: "#ffffff" }}>#</th>
                        <th style={{ backgroundColor: "#ffffff" }}>Name</th>
                        <th style={{ backgroundColor: "#ffffff" }}>Tag</th>
                        <th style={{ backgroundColor: "#ffffff" }}>Replicate</th>
                        <th style={{ backgroundColor: "#ffffff" }}>Processing state</th>
                        <th style={{ backgroundColor: "#ffffff" }}>Genotype</th>
                        {attributeColumns.map((attribute_tag) => <th key={attribute_tag} style={{ backgroundColor: "#ffffff" }}><Attribute attribute_tag={attribute_tag} /></th>)}
                        <th style={{ backgroundColor: "#ffffff" }}>Excluded</th>
                        <th style={{ backgroundColor: "#ffffff" }}>Lost</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, idx) => {
                        const full = fullByTag.get(row.sample_tag)
                        const excluded = full?.excluded === true
                        const lost = full?.lost === true
                        const selected = selectedSampleTags.includes(row.sample_tag)
                        return <tr key={row.sample_tag} style={{ opacity: excluded || lost ? 0.5 : 1 }}>
                            {selectable ? <td><Checkbox checked={selected} onChange={() => onToggleSelectSample(row.sample_tag)} /></td> : null}
                            <td>{idx + 1}</td>
                            <td>{row.sample_name}</td>
                            <td>{row.sample_tag}</td>
                            <td>{_.isNumber(row.replicate) ? <Tag minimal intent="primary">Replicate {row.replicate}</Tag> : null}</td>
                            <td>{allowStateChange ? <SampleProcessingStateChipWithMenu tag={row.sample_tag} submission_tag={submission_tag} /> : <SampleProcessingStateChip tag={row.sample_tag} />}</td>
                            <td>{row.genotype}</td>
                            {attributeColumns.map((attribute_tag) => <td key={attribute_tag}>{row[attribute_tag]}</td>)}
                            <td><Checkbox checked={excluded} onChange={(e) => setSampleExcluded({ tag: row.sample_tag, excluded: e.target.checked })} /></td>
                            <td><Checkbox checked={lost} onChange={(e) => setSampleLost({ tag: row.sample_tag, lost: e.target.checked })} /></td>
                        </tr>
                    })}
                </tbody>
            </HTMLTable>
            {isLoading ? <div>Loading samples...</div> : null}
            {!isLoading && rows.length === 0 ? <div>No samples found</div> : null}
        </div>
    )
}
