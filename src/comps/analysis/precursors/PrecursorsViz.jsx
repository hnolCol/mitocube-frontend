import { useMemo, useState } from "react";
import _ from "lodash";
import SequenceViewer from "./SequenceViewer";
import PrecursorIntensityPlot from "./PrecursorIntensityPlot";
import PrecursorCorrelationMatrix from "./PrecursorCorrelationMatrix";
import PositionCorrelationProfile from "./PositionCorrelationProfile";
import WithPrecursorIntensities from "./WithPrecursorIntensities";
import PrecursorRegulation from "./PrecursorRegulation";
import { mapPrecursorsToSequence, computeCorrelationMatrix } from "./precursorUtils";

const cardStyle = {
    backgroundColor: "#fff",
    border: "1px solid #e9ecef",
    borderRadius: "6px",
    padding: "12px 14px",
    boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
    boxSizing: "border-box"
};

const cardTitleStyle = { fontWeight: 600, fontSize: "14px", color: "#212529" };

function CorrelationViews({ precursor_tags, submission_tag, children }) {
    return (
        <WithPrecursorIntensities
            Component={({ intensityData }) => {
                const correlationData = computeCorrelationMatrix(precursor_tags, intensityData);
                if (!correlationData || correlationData.precursor_tags.length < 2) {
                    return (
                        <div style={{ padding: "2rem", textAlign: "center", color: "#666", backgroundColor: "#f8f9fa", borderRadius: "5px", border: "1px solid #e9ecef" }}>
                            <p>Not enough quantified precursors to compute correlations.</p>
                        </div>
                    );
                }
                return children({ correlationData });
            }}
            submission_tag={submission_tag}
            precursor_tags={precursor_tags}
        />
    );
}

/**
 * Main precursors visualization component.
 * Displays a protein sequence with mapped precursors, intensity profiles,
 * correlation views and per-condition regulation.
 *
 * @param {string} props.submission_tag
 * @param {string} props.selectedProteinTag - protein group tag
 * @param {Object[]} props.precursors - Precursor response objects
 * @param {Object[]} props.sequences - sequence responses of every protein in the group
 * @param {Map} props.caTagMap - ca_tag -> text map (from WithTagMaps)
 */
function PrecursorsViz({
    submission_tag,
    selectedProteinTag,
    precursors = [],
    sequences = [],
    caTagMap,
    attributeTagMap,
    proteinTagMap,
    ca_tags,
    attribute_tags
}) {
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedPrecursorTags, setSelectedPrecursorTags] = useState([]);
    const [hoverPrecursorTag, setHoverPrecursorTag] = useState(null);
    const [activeView, setActiveView] = useState("sequence");

    // Pick the group member's sequence that contains the most precursors
    const sequence = useMemo(() => {
        if (!_.isArray(sequences) || sequences.length === 0) return "";
        if (sequences.length === 1) return _.isString(sequences[0]?.sequence) ? sequences[0].sequence : "";
        let best = "";
        let bestCount = -1;
        sequences.forEach(s => {
            if (!_.isString(s?.sequence)) return;
            const count = mapPrecursorsToSequence(precursors, s.sequence).length;
            if (count > bestCount) { bestCount = count; best = s.sequence; }
        });
        return best;
    }, [sequences, precursors]);

    const mappedPrecursors = useMemo(() => mapPrecursorsToSequence(precursors, sequence), [precursors, sequence]);

    const unmappedPrecursors = useMemo(() => {
        const mappedTags = new Set(mappedPrecursors.map(p => p.tag));
        return precursors.filter(p => !mappedTags.has(p.tag));
    }, [precursors, mappedPrecursors]);

    // Intensity/correlation/regulation views use ALL precursors of the group,
    // not only the ones that mapped to the displayed sequence
    const allPrecursorTags = useMemo(() => precursors.map(p => p.tag), [precursors]);

    const handlePrecursorSelect = (precursorTag) => {
        setSelectedPrecursorTags(prev =>
            prev.includes(precursorTag) ? prev.filter(t => t !== precursorTag) : [...prev, precursorTag]
        );
    };

    // Always store a tag (SequenceViewer passes the precursor object)
    const handlePrecursorHover = (precursorTag) => setHoverPrecursorTag(precursorTag ?? null);

    if (!sequence) {
        return (
            <div style={{ padding: "2rem", textAlign: "center", color: "#666", backgroundColor: "#f8f9fa", borderRadius: "5px", border: "1px solid #e9ecef" }}>
                <p>No sequence available for protein {selectedProteinTag}.</p>
            </div>
        );
    }

    if (precursors.length === 0) {
        return (
            <div style={{ padding: "2rem", textAlign: "center", color: "#666", backgroundColor: "#f8f9fa", borderRadius: "5px", border: "1px solid #e9ecef" }}>
                <p>No precursors quantified for protein {selectedProteinTag} in submission {submission_tag}.</p>
            </div>
        );
    }

    const viewOptions = [
        { value: "sequence", label: "Sequence View" },
        { value: "correlation", label: "Correlation Matrix" },
        { value: "position", label: "Position Profile" },
        { value: "regulation", label: "Regulation" }
    ];

    return (
        <div
            className="div--expand"
            style={{
                overflowY: "auto",
                overflowX: "hidden",
                minWidth: 0,
                height: "90vh",
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
                boxSizing: "border-box"
            }}
        >
            <h3>Precursor Mapping &amp; Analysis</h3>
            <div style={{ padding: "10px", backgroundColor: "#f8f9fa", borderRadius: "4px", border: "1px solid #e9ecef" }}>
                <div><strong>Protein:</strong> {selectedProteinTag}</div>
                <div><strong>Length:</strong> {sequence.length} amino acids</div>
                <div><strong>Precursors:</strong> {precursors.length}</div>
                <div><strong>Mapped to sequence:</strong> {mappedPrecursors.length}</div>
                {unmappedPrecursors.length > 0 && (
                    <div style={{ color: "#dc3545" }}>
                        <strong>Unmapped:</strong> {unmappedPrecursors.map(p => p.tag).join(", ")} (not found in any sequence of this protein group)
                    </div>
                )}
                <div><strong>Selected:</strong> {selectedPrecursorTags.length} precursors for intensity analysis</div>
            </div>
            <div style={{ maxWidth: "600px" }}>
                <input
                    type="text"
                    placeholder="Search precursors by tag, sequence or charge..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="search-input"
                    style={{ width: "100%", padding: "8px", fontSize: "14px", boxSizing: "border-box" }}
                />
            </div>

            {/* Sequence + intensity: two matching cards that wrap on narrow screens */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "stretch", minWidth: 0 }}>
                <div style={{ ...cardStyle, flex: "0 1 auto", maxWidth: "100%", overflowX: "auto" }}>
                    <div style={{ ...cardTitleStyle, marginBottom: "8px" }}>Sequence Coverage</div>
                    <SequenceViewer
                        sequence={sequence}
                        precursors={mappedPrecursors}
                        charactersPerLine={36}
                        charWidth={16}
                        lineHeight={28}
                        searchTerm={searchTerm}
                        selectedPrecursorTags={selectedPrecursorTags}
                        hoverPrecursorTag={hoverPrecursorTag}
                        onPrecursorClick={(p) => handlePrecursorSelect(p.tag)}
                        onPrecursorHover={(p) => handlePrecursorHover(p?.tag)}
                    />
                </div>

                <div
                    style={{
                        ...cardStyle,
                        flex: "1 1 380px",
                        minWidth: "320px",
                        maxWidth: "100%",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px"
                    }}
                >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                        <div style={cardTitleStyle}>Precursor Intensities Across Samples</div>
                        {selectedPrecursorTags.length > 0 && (
                            <button
                                onClick={() => setSelectedPrecursorTags([])}
                                style={{ background: "none", border: "1px solid #dee2e6", borderRadius: "4px", padding: "2px 8px", fontSize: "12px", color: "#495057", cursor: "pointer", flexShrink: 0 }}
                            >
                                Clear all
                            </button>
                        )}
                    </div>

                    <WithPrecursorIntensities
                        Component={PrecursorIntensityPlot}
                        submission_tag={submission_tag}
                        precursor_tags={selectedPrecursorTags.length > 0 ? selectedPrecursorTags : allPrecursorTags}
                        selectedPrecursorTags={selectedPrecursorTags}
                        hoverPrecursorTag={hoverPrecursorTag}
                        width={400}
                        height={320}
                        onPrecursorHover={handlePrecursorHover}
                    />

                    {selectedPrecursorTags.length > 0 && (
                        <div style={{ borderTop: "1px solid #e9ecef", paddingTop: "8px", marginTop: "4px" }}>
                            <div style={{ fontWeight: 600, marginBottom: "6px", fontSize: "12px", color: "#495057" }}>
                                Selected ({selectedPrecursorTags.length})
                            </div>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                                {selectedPrecursorTags.map(precursorTag => (
                                    <div
                                        key={precursorTag}
                                        onMouseEnter={() => handlePrecursorHover(precursorTag)}
                                        onMouseLeave={() => handlePrecursorHover(null)}
                                        style={{
                                            padding: "2px 8px",
                                            backgroundColor: hoverPrecursorTag === precursorTag ? "#fff5f5" : "#f8f9fa",
                                            border: `1px solid ${hoverPrecursorTag === precursorTag ? "#ff6b6b" : "#dee2e6"}`,
                                            borderRadius: "12px",
                                            fontSize: "12px",
                                            fontFamily: "monospace",
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "6px"
                                        }}
                                    >
                                        {precursorTag}
                                        <span
                                            onClick={() => handlePrecursorSelect(precursorTag)}
                                            style={{ cursor: "pointer", color: "#dc3545", fontWeight: "bold" }}
                                            title="Deselect precursor"
                                        >
                                            ×
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div style={{ borderTop: "1px solid #e9ecef", paddingTop: "1rem" }}>
                <div style={{ marginBottom: "1rem", display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
                    <span style={{ fontWeight: "bold", marginRight: "0.5rem" }}>View:</span>
                    {viewOptions.map(option => (
                        <button
                            key={option.value}
                            onClick={() => setActiveView(option.value)}
                            style={{
                                padding: "6px 12px",
                                border: "1px solid #dee2e6",
                                borderRadius: "4px",
                                backgroundColor: activeView === option.value ? "#4285f4" : "white",
                                color: activeView === option.value ? "white" : "#212529",
                                cursor: "pointer",
                                fontSize: "13px"
                            }}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
                <div style={{ minHeight: "400px" }}>
                    {activeView === "sequence" && (
                        <div style={{ padding: "1rem", backgroundColor: "#f8f9fa", borderRadius: "4px", border: "1px solid #e9ecef" }}>
                            <p>Sequence view is shown in the top row. Use the search and selection tools above.</p>
                        </div>
                    )}
                    {activeView === "correlation" && (
                        <CorrelationViews precursor_tags={allPrecursorTags} submission_tag={submission_tag}>
                            {({ correlationData }) => (
                                <PrecursorCorrelationMatrix
                                    precursor_tags={allPrecursorTags}
                                    correlationData={correlationData}
                                    hoverPrecursorTag={hoverPrecursorTag}
                                    width="100%"
                                    height={400}
                                    onPrecursorHover={handlePrecursorHover}
                                />
                            )}
                        </CorrelationViews>
                    )}
                    {activeView === "position" && (
                        <CorrelationViews precursor_tags={allPrecursorTags} submission_tag={submission_tag}>
                            {({ correlationData }) => (
                                <PositionCorrelationProfile
                                    precursor_tags={allPrecursorTags}
                                    correlationData={correlationData}
                                    hoverPrecursorTag={hoverPrecursorTag}
                                    sequence={sequence}
                                    width="100%"
                                    height={400}
                                    onPrecursorHover={handlePrecursorHover}
                                />
                            )}
                        </CorrelationViews>
                    )}
                    {activeView === "regulation" && (
                        <WithPrecursorIntensities
                            Component={PrecursorRegulation}
                            submission_tag={submission_tag}
                            precursor_tags={allPrecursorTags}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}

export default PrecursorsViz;