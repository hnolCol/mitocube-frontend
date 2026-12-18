import { useMemo, useState } from "react";
import _ from "lodash";
import { api } from "@/api";
import { Loading } from "@/comps/core/base/states/Loading";
import { computeConditionRegulation, computeGroupClustering } from "./precursorUtils";

/**
 * Regulation table for the precursor tab: per-condition mean log2 intensity,
 * pairwise log2FC, and whether each precursor clusters by group or by sample.
 * Conditions are defined by ONE chosen attribute; headers show the resolved
 * condition names (e.g. "WT"), never raw ca tags.
 *
 * @param {string} props.submission_tag
 * @param {string[]} props.precursor_tags
 * @param {Object} props.intensityData - { precursor_tag: { intensities: { sample_tag: number } } }
 */
function PrecursorRegulation({ submission_tag, precursor_tags = [], intensityData = {} }) {
    // GET /submissions/{tag}/samples/ca -> [{ tag: sample_tag, <attribute_tag>: [ca_tag, ...], ... }]
    const { data: sampleCas, isLoading: caLoading } =
        api.submissions.condition_applications.useGetSubmissionSampleConditionApplications(
            { tag: submission_tag },
            { enabled: _.isString(submission_tag), staleTime: Infinity }
        );

    const attributeTags = useMemo(() => {
        if (!_.isArray(sampleCas)) return [];
        return _.uniq(sampleCas.flatMap(row =>
            _.isPlainObject(row) ? Object.keys(_.omit(row, "tag")) : []
        )).sort();
    }, [sampleCas]);

    // Default to the attribute with the most distinct values
    const [selectedAttribute, setSelectedAttribute] = useState(null);
    const activeAttribute = useMemo(() => {
        if (_.isString(selectedAttribute) && attributeTags.includes(selectedAttribute)) return selectedAttribute;
        if (attributeTags.length === 0) return null;
        const counts = attributeTags.map(attr => ({
            attr,
            n: _.uniq(sampleCas.flatMap(row => _.flatMap([row?.[attr]]).filter(_.isString))).length
        }));
        counts.sort((a, b) => b.n - a.n);
        return counts[0].attr;
    }, [selectedAttribute, attributeTags, sampleCas]);

    // All ca tags used by the active attribute, resolved to human-readable text locally
    const allCaTags = useMemo(() => {
        if (!_.isArray(sampleCas) || !_.isString(activeAttribute)) return [];
        return _.uniq(sampleCas.flatMap(row =>
            _.isPlainObject(row) ? _.flatMap([row[activeAttribute]]).filter(_.isString) : []
        )).sort();
    }, [sampleCas, activeAttribute]);

    const caTextQueries = api.condition_applications.useGetConditionApplicationTexts(
        { tags: allCaTags },
        { enabled: allCaTags.length > 0, staleTime: Infinity }
    );

    const caTextMap = useMemo(() => {
        const m = new Map();
        allCaTags.forEach((t, i) => {
            const d = caTextQueries[i]?.data;
            if (_.isString(d) && d.length > 0) m.set(t, d);
            else if (_.isObject(d)) m.set(t, d.text || d.tag || t);
        });
        return m;
    }, [allCaTags, caTextQueries.map(q => q?.data).join("|")]);

    const sampleToCondition = useMemo(() => {
        const map = {};
        if (_.isArray(sampleCas) && _.isString(activeAttribute)) {
            sampleCas.forEach(row => {
                if (!_.isPlainObject(row) || !_.isString(row.tag)) return;
                const label = _.flatMap([row[activeAttribute]])
                    .filter(_.isString)
                    .map(t => caTextMap.get(t) || t)
                    .join("+");
                if (label.length > 0) map[row.tag] = label;
            });
        }
        return map;
    }, [sampleCas, activeAttribute, caTextMap]);

    const regulation = useMemo(
        () => computeConditionRegulation(precursor_tags, intensityData, sampleToCondition),
        [precursor_tags, intensityData, sampleToCondition]
    );
    const clustering = useMemo(
        () => computeGroupClustering(precursor_tags, intensityData, sampleToCondition),
        [precursor_tags, intensityData, sampleToCondition]
    );

    if (caLoading) return <Loading />;
    if (!regulation) {
        return (
            <div style={{ padding: "2rem", textAlign: "center", color: "#666", backgroundColor: "#f8f9fa", borderRadius: "5px", border: "1px solid #e9ecef" }}>
                <p>Not enough condition-annotated samples to compute precursor regulation (need at least 2 conditions).</p>
            </div>
        );
    }

    const fcKeys = regulation.conditions.length > 1
        ? _.uniq(regulation.precursor_tags.flatMap(t => Object.keys(regulation.log2fc[t])))
        : [];

    const th = { padding: "8px", border: "1px solid #dee2e6", textAlign: "left", whiteSpace: "nowrap" };
    const td = { padding: "6px 8px", border: "1px solid #dee2e6" };
    const stickyTh = { ...th, position: "sticky", top: 0, zIndex: 1, backgroundColor: "#f1f3f5" };

    return (
        <div style={{ paddingBottom: "2rem" }}>
            {attributeTags.length > 1 && (
                <div style={{ marginBottom: "0.75rem", display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "13px" }}>
                    <span style={{ fontWeight: "bold" }}>Group by:</span>
                    <select
                        value={activeAttribute ?? ""}
                        onChange={(e) => setSelectedAttribute(e.target.value)}
                        style={{ padding: "4px 8px", fontSize: "13px", borderRadius: "4px", border: "1px solid #dee2e6" }}
                    >
                        {attributeTags.map(attr => <option key={attr} value={attr}>{attr}</option>)}
                    </select>
                </div>
            )}
            {/* maxHeight fits inside the outer 90vh panel of PrecursorsViz; the spacer div
                after the table guarantees the last row can scroll fully into view */}
            <div style={{ overflow: "auto", maxHeight: "calc(90vh - 300px)", border: "1px solid #dee2e6", borderRadius: "4px" }}>
                <table style={{ borderCollapse: "collapse", width: "100%", fontSize: "13px" }}>
                    <thead>
                        <tr>
                            <th style={stickyTh}>Precursor</th>
                            <th style={stickyTh}>Correlates by</th>
                            {regulation.conditions.map(c => (
                                <th key={c} style={stickyTh} title={c}>Mean log2 ({c})</th>
                            ))}
                            {fcKeys.map(k => (
                                <th key={k} style={stickyTh} title={k}>log2FC {k}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {regulation.precursor_tags.map(tag => (
                            <tr key={tag}>
                                <td style={{ ...td, fontFamily: "monospace" }}>{tag}</td>
                                <td style={{ ...td, fontWeight: "bold" }}>{clustering[tag] ?? "–"}</td>
                                {regulation.conditions.map(c => (
                                    <td key={c} style={td}>
                                        {_.isFinite(regulation.means[tag][c]) ? regulation.means[tag][c].toFixed(2) : "–"}
                                    </td>
                                ))}
                                {fcKeys.map(k => {
                                    const v = regulation.log2fc[tag][k];
                                    const color = !_.isFinite(v) ? "#6c757d" : v > 1 ? "#dc3545" : v < -1 ? "#198754" : "#212529";
                                    return (
                                        <td key={k} style={{ ...td, color, fontWeight: _.isFinite(v) && Math.abs(v) > 1 ? "bold" : "normal" }}>
                                            {_.isFinite(v) ? v.toFixed(2) : "–"}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div style={{ height: "1rem" }} />
            </div>
        </div>
    );
}

export default PrecursorRegulation;