import { useMemo, useState } from "react";

const LABEL_WIDTH = 50;
const LINE_GAP = 4;
const TOP_PADDING = 10;
const RIGHT_PADDING = 12;

const DEFAULT_COLORS = {
    background: "#f8f9fa",
    text: "#212529",
    precursorDefault: "#4285f4",
    precursorHover: "#ff6b6b",
    precursorMatch: "#51cf66",
    highlight: "#ffeaa7"
};

function hashColor(tag) {
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
        hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    return `hsl(${Math.abs(hash) % 360}, 70%, 58%)`;
}

/**
 * Parse a modification string 'residue+peptidePosition:unimodId', e.g. 'T4:21',
 * as returned by the precursor API. Returns null for malformed strings.
 */
function parseModificationString(modificationString) {
    const match = /^(\w)(\d+):(\d+)$/.exec(String(modificationString || "").trim());
    if (!match) return null;
    return { residue: match[1].toUpperCase(), position: parseInt(match[2], 10), unimodId: parseInt(match[3], 10) };
}

/**
 * SequenceViewer component for visualizing precursors mapped to a protein sequence.
 *
 * @param {Object} props
 * @param {string} props.sequence - The protein amino acid sequence
 * @param {Array<Object>} props.precursors - Array of precursor objects ({ tag, sequence, charge, start, end }), 1-indexed inclusive
 * @param {number} [props.charactersPerLine=60] - Amino acids per line
 * @param {number} [props.charWidth=14] - Width of each character in pixels
 * @param {number} [props.lineHeight=24] - Height of each line in pixels
 * @param {string} [props.searchTerm=""] - Search term to filter/highlight precursors
 * @param {string[]} [props.selectedPrecursorTags=[]] - Tags selected in the parent (outlined)
 * @param {string} [props.hoverPrecursorTag] - Tag hovered elsewhere (e.g. in the intensity plot)
 * @param {Object} [props.modificationMeta={}] - Optional map unimodId -> { text, color } for the
 *        modification markers (e.g. from /api/modifications). Falls back to a deterministic color
 *        and 'UniMod <id>' labels.
 * @param {Function} [props.onPrecursorClick] - (precursor) => void
 * @param {Function} [props.onPrecursorHover] - (precursor | null) => void
 * @param {Function} [props.onModClick] - (marker) => void, marker: { proteinPosition, residue, unimodId, count, precursorTags }
 */
function SequenceViewer({
    sequence = "",
    precursors = [],
    charactersPerLine = 60,
    charWidth = 14,
    lineHeight = 24,
    colors = DEFAULT_COLORS,
    searchTerm = "",
    selectedPrecursorTags = [],
    hoverPrecursorTag = null,
    modificationMeta = {},
    onPrecursorClick,
    onPrecursorHover,
    onModClick
}) {
    const [hoveredPrecursor, setHoveredPrecursor] = useState(null);
    const [selectedPrecursor, setSelectedPrecursor] = useState(null);
    const [hoveredMod, setHoveredMod] = useState(null);

    const modColor = (unimodId) => (modificationMeta[unimodId] && modificationMeta[unimodId].color) || hashColor(`unimod_${unimodId}`);
    const modText = (unimodId) => (modificationMeta[unimodId] && modificationMeta[unimodId].text) || `UniMod ${unimodId}`;

    const lowerSearch = searchTerm.trim().toLowerCase();
    const isSearching = lowerSearch.length > 0;

    const filteredPrecursors = useMemo(() => {
        if (!isSearching) return precursors;
        return precursors.filter(p =>
            (p.tag && p.tag.toLowerCase().includes(lowerSearch)) ||
            (p.sequence && p.sequence.toLowerCase().includes(lowerSearch)) ||
            (p.charge !== undefined && p.charge !== null && String(p.charge).includes(lowerSearch))
        );
    }, [precursors, lowerSearch, isSearching]);

    const precursorGroups = useMemo(() => {
        const groups = {};
        filteredPrecursors.forEach(p => {
            const key = `${p.start}-${p.end}`;
            if (!groups[key]) groups[key] = [];
            groups[key].push(p);
        });
        return groups;
    }, [filteredPrecursors]);

    // Per-position coverage (1-indexed) so each letter doesn't scan all precursors
    const { coverage, matchCoverage, coveragePct } = useMemo(() => {
        const cov = new Uint8Array(sequence.length + 2);
        const match = new Uint8Array(sequence.length + 2);
        precursors.forEach(p => {
            for (let i = Math.max(1, p.start); i <= Math.min(p.end, sequence.length); i++) cov[i] = 1;
        });
        if (isSearching) {
            filteredPrecursors.forEach(p => {
                for (let i = Math.max(1, p.start); i <= Math.min(p.end, sequence.length); i++) match[i] = 1;
            });
        }
        const covered = cov.reduce((a, b) => a + b, 0);
        return {
            coverage: cov,
            matchCoverage: match,
            coveragePct: sequence.length ? Math.round((100 * covered) / sequence.length) : 0
        };
    }, [precursors, filteredPrecursors, isSearching, sequence.length]);

    // Modification markers aggregated per (line, column, modification) so that many
    // precursors supporting the same site (e.g. 20 phospho peptides over S473) render as a
    // single marker with a count instead of overlapping circles. Distinct modifications at
    // the same position get stacked into vertical lanes (non-overlapping in dense regions).
    const { modMarkers, modPositionColors, modLegend } = useMemo(() => {
        const aggregated = {};
        filteredPrecursors.forEach(p => {
            if (!Array.isArray(p.modifications) || !p.start) return;
            p.modifications.forEach(modificationString => {
                const parsed = parseModificationString(modificationString);
                if (!parsed) return;
                const proteinPosition = p.start + parsed.position - 1;
                if (proteinPosition < 1 || proteinPosition > sequence.length) return;
                const key = `${proteinPosition}_${parsed.unimodId}`;
                if (!aggregated[key]) {
                    aggregated[key] = {
                        proteinPosition,
                        residue: parsed.residue,
                        unimodId: parsed.unimodId,
                        precursorTags: new Set()
                    };
                }
                aggregated[key].precursorTags.add(p.tag);
            });
        });

        // lane assignment: distinct modifications at the same protein position are stacked
        const byPosition = {};
        Object.values(aggregated).forEach(marker => {
            (byPosition[marker.proteinPosition] = byPosition[marker.proteinPosition] || []).push(marker);
        });
        Object.values(byPosition).forEach(group => {
            group.sort((a, b) => a.unimodId - b.unimodId).forEach((marker, index) => {
                marker.lane = index % 3; // 0 = on the bar, 1 = above, 2 = below
            });
        });

        const positionColors = {};
        const legend = {};
        Object.values(aggregated).forEach(marker => {
            positionColors[marker.proteinPosition] = modColor(marker.unimodId);
            if (!legend[marker.unimodId]) legend[marker.unimodId] = { text: modText(marker.unimodId), color: modColor(marker.unimodId), count: 0 };
            legend[marker.unimodId].count += 1;
        });

        return { modMarkers: Object.values(aggregated), modPositionColors: positionColors, modLegend: legend };
    }, [filteredPrecursors, sequence.length, modificationMeta]);

    const selectedSet = useMemo(() => new Set(selectedPrecursorTags), [selectedPrecursorTags]);
    const activeHoverTag = hoveredPrecursor?.tag ?? hoverPrecursorTag;

    const handlePrecursorClick = (precursor) => {
        setSelectedPrecursor(selectedPrecursor?.tag === precursor.tag ? null : precursor);
        if (onPrecursorClick) onPrecursorClick(precursor);
    };

    const handlePrecursorMouseEnter = (precursor) => {
        setHoveredPrecursor(precursor);
        if (onPrecursorHover) onPrecursorHover(precursor);
    };

    const handlePrecursorMouseLeave = () => {
        setHoveredPrecursor(null);
        if (onPrecursorHover) onPrecursorHover(null);
    };

    // Split a precursor (0-indexed, inclusive) into one segment per sequence line
    const getSegments = (start, end) => {
        const segments = [];
        let s = start;
        while (s <= end) {
            const lineIndex = Math.floor(s / charactersPerLine);
            const lineEnd = Math.min(end, (lineIndex + 1) * charactersPerLine - 1);
            segments.push({
                lineIndex,
                x: (s - lineIndex * charactersPerLine) * charWidth,
                width: (lineEnd - s + 1) * charWidth
            });
            s = lineEnd + 1;
        }
        return segments;
    };

    const sequenceLines = useMemo(() => {
        const lines = [];
        for (let i = 0; i < sequence.length; i += charactersPerLine) {
            lines.push(sequence.slice(i, i + charactersPerLine));
        }
        return lines;
    }, [sequence, charactersPerLine]);

    const LINE_STRIDE = lineHeight + LINE_GAP;
    const totalWidth = LABEL_WIDTH + charactersPerLine * charWidth + RIGHT_PADDING;
    const totalHeight = TOP_PADDING * 2 + sequenceLines.length * LINE_STRIDE;

    const details = hoveredPrecursor || selectedPrecursor;
    const detailSeq = details ? (details.sequence || sequence.slice(details.start - 1, details.end)) : "";
    const detailCharge = details ? (details.charge ?? details.tag?.split(".")[1] ?? "-") : "-";

    const statStyle = { color: "#495057" };

    return (
        <div className="sequence-viewer" style={{ width: `${totalWidth}px`, fontSize: "13px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", marginBottom: "8px", ...statStyle }}>
                <span><strong>{sequence.length}</strong> aa</span>
                <span><strong>{precursors.length}</strong> precursors</span>
                <span><strong>{coveragePct}%</strong> coverage</span>
                {isSearching && (
                    filteredPrecursors.length > 0
                        ? <span><strong>{filteredPrecursors.length}</strong> matching search</span>
                        : <span style={{ color: "#dc3545" }}>No matches</span>
                )}
                {modMarkers.length > 0 && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                        <strong>{modMarkers.length}</strong> modified sites:
                        {Object.entries(modLegend).map(([unimodId, entry]) => (
                            <span key={unimodId} style={{ display: "inline-flex", alignItems: "center", gap: "3px" }} title={`${entry.text} (UniMod ${unimodId})`}>
                                <span
                                    style={{
                                        display: "inline-block",
                                        width: "9px",
                                        height: "9px",
                                        borderRadius: "50%",
                                        backgroundColor: entry.color,
                                        border: "1px solid rgba(0,0,0,0.35)"
                                    }}
                                />
                                {entry.text} ({entry.count})
                            </span>
                        ))}
                    </span>
                )}
            </div>

            <div
                style={{
                    position: "relative",
                    width: `${totalWidth}px`,
                    height: `${totalHeight}px`,
                    border: "1px solid #dee2e6",
                    borderRadius: "4px",
                    backgroundColor: colors.background,
                    fontFamily: "monospace"
                }}
            >
                <svg
                    width={totalWidth}
                    height={totalHeight}
                    style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }}
                >
                    {Object.entries(precursorGroups).map(([key, group]) => {
                        const segments = getSegments(group[0].start - 1, group[0].end - 1);
                        const rectHeight = Math.max(8, lineHeight - 8 - (group.length - 1) * 2);
                        return group.map((p, idx) =>
                            segments.map(seg => {
                                const isHovered = activeHoverTag === p.tag;
                                const isSelected = selectedSet.has(p.tag);
                                const color = isHovered
                                    ? colors.precursorHover
                                    : isSearching ? colors.precursorMatch
                                    : p.tag ? hashColor(p.tag) : colors.precursorDefault;
                                return (
                                    <rect
                                        key={`${key}-${p.tag}-${idx}-${seg.lineIndex}`}
                                        x={LABEL_WIDTH + seg.x}
                                        y={TOP_PADDING + seg.lineIndex * LINE_STRIDE + 4 + idx * 2}
                                        width={seg.width}
                                        height={rectHeight}
                                        rx={3}
                                        fill={color}
                                        fillOpacity={isHovered ? 0.6 : isSelected ? 0.5 : 0.28}
                                        stroke={isSelected && !isHovered ? "#212529" : color}
                                        strokeWidth={isSelected || isHovered ? 2 : 1.25}
                                        style={{ pointerEvents: "auto", cursor: "pointer" }}
                                        onMouseEnter={() => handlePrecursorMouseEnter(p)}
                                        onMouseLeave={handlePrecursorMouseLeave}
                                        onClick={(e) => { e.stopPropagation(); handlePrecursorClick(p); }}
                                    />
                                );
                            })
                        );
                    })}

                    {modMarkers.map(marker => {
                        const lineIndex = Math.floor((marker.proteinPosition - 1) / charactersPerLine);
                        const column = (marker.proteinPosition - 1) % charactersPerLine;
                        const cx = LABEL_WIDTH + column * charWidth + charWidth / 2;
                        const cy = TOP_PADDING + lineIndex * LINE_STRIDE + lineHeight / 2 + (marker.lane === 1 ? -10 : marker.lane === 2 ? 10 : 0);
                        const count = marker.precursorTags.size;
                        const isHoveredMod = hoveredMod && hoveredMod.proteinPosition === marker.proteinPosition && hoveredMod.unimodId === marker.unimodId;
                        const color = modColor(marker.unimodId);
                        const radius = count > 1 ? 7 : 5;
                        return (
                            <g
                                key={`mod_${marker.proteinPosition}_${marker.unimodId}`}
                                style={{ pointerEvents: "auto", cursor: "pointer" }}
                                onMouseEnter={() => setHoveredMod({ ...marker, count, text: modText(marker.unimodId), color })}
                                onMouseLeave={() => setHoveredMod(null)}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (onModClick) onModClick({ proteinPosition: marker.proteinPosition, residue: marker.residue, unimodId: marker.unimodId, count, precursorTags: Array.from(marker.precursorTags) });
                                }}
                            >
                                <circle
                                    cx={cx}
                                    cy={cy}
                                    r={isHoveredMod ? radius + 1.5 : radius}
                                    fill={color}
                                    fillOpacity={isHoveredMod ? 0.95 : 0.85}
                                    stroke={isHoveredMod ? "#212529" : "#ffffff"}
                                    strokeWidth={isHoveredMod ? 2 : 1}
                                />
                                {count > 1 ? (
                                    <text
                                        x={cx}
                                        y={cy + 3}
                                        textAnchor="middle"
                                        fontSize={count > 9 ? 7 : 9}
                                        fontWeight={700}
                                        fill="#ffffff"
                                        style={{ pointerEvents: "none", userSelect: "none" }}
                                    >
                                        {count > 9 ? "9+" : count}
                                    </text>
                                ) : null}
                            </g>
                        );
                    })}
                </svg>

                <div style={{ padding: `${TOP_PADDING}px 0` }}>
                    {sequenceLines.map((line, lineIndex) => (
                        <div
                            key={lineIndex}
                            style={{ display: "flex", alignItems: "center", height: `${lineHeight}px`, marginBottom: `${LINE_GAP}px` }}
                        >
                            <div
                                style={{
                                    width: `${LABEL_WIDTH}px`,
                                    boxSizing: "border-box",
                                    textAlign: "right",
                                    paddingRight: "10px",
                                    color: "#868e96",
                                    fontSize: "11px",
                                    userSelect: "none"
                                }}
                            >
                                {lineIndex * charactersPerLine + 1}
                            </div>
                            <div style={{ display: "flex" }}>
                                {line.split("").map((aa, charIndex) => {
                                    const position = lineIndex * charactersPerLine + charIndex + 1;
                                    const isMatch = matchCoverage[position] === 1;
                                    const isCovered = coverage[position] === 1;
                                    const modColorHere = modPositionColors[position];
                                    return (
                                        <span
                                            key={position}
                                            title={`Position ${position}${modColorHere ? " - modified" : ""}`}
                                            style={{
                                                width: `${charWidth}px`,
                                                height: `${lineHeight}px`,
                                                display: "inline-flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                backgroundColor: modColorHere
                                                    ? `${modColorHere}40`
                                                    : isMatch ? colors.highlight : isCovered ? "#eef1f4" : "transparent",
                                                color: isCovered ? colors.text : "#adb5bd",
                                                fontSize: "14px",
                                                fontWeight: isMatch || modColorHere ? 700 : isCovered ? 600 : 400,
                                                cursor: "default"
                                            }}
                                        >
                                            {aa}
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div
                style={{
                    marginTop: "10px",
                    minHeight: "58px",
                    padding: "8px 10px",
                    border: "1px solid #e9ecef",
                    borderRadius: "4px",
                    backgroundColor: "#fff",
                    boxSizing: "border-box"
                }}
            >
                {hoveredMod ? (
                    <>
                        <div style={{ fontWeight: 600, marginBottom: "4px", display: "flex", alignItems: "center", gap: "6px" }}>
                            <span
                                style={{
                                    display: "inline-block",
                                    width: "10px",
                                    height: "10px",
                                    borderRadius: "50%",
                                    backgroundColor: hoveredMod.color,
                                    border: "1px solid #212529"
                                }}
                            />
                            Modification:{" "}
                            <span style={{ fontFamily: "monospace" }}>
                                {hoveredMod.residue}{hoveredMod.proteinPosition}
                            </span>{" "}
                            &middot; {hoveredMod.text} (UniMod {hoveredMod.unimodId})
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", ...statStyle }}>
                            <span>
                                <strong>Supporting precursors:</strong> {hoveredMod.count}
                            </span>
                            <span style={{ fontFamily: "monospace", fontSize: "12px" }}>
                                {Array.from(hoveredMod.precursorTags).slice(0, 4).join("  ")}
                                {hoveredMod.count > 4 ? "  …" : ""}
                            </span>
                        </div>
                    </>
                ) : details ? (
                    <>
                        <div style={{ fontWeight: 600, marginBottom: "4px" }}>
                            {hoveredPrecursor ? "Hovered" : "Selected"}:{" "}
                            <span style={{ fontFamily: "monospace" }}>{details.tag}</span>
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", ...statStyle }}>
                            <span><strong>Sequence:</strong> <span style={{ fontFamily: "monospace" }}>{detailSeq}</span></span>
                            <span><strong>Charge:</strong> {detailCharge}</span>
                            <span><strong>Position:</strong> {details.start}–{details.end}</span>
                            <span><strong>Length:</strong> {details.end - details.start + 1} aa</span>
                        </div>
                    </>
                ) : (
                    <span style={{ color: "#868e96" }}>
                        Hover a precursor to see details · click to add it to the intensity plot
                    </span>
                )}
            </div>

            <div style={{ marginTop: "6px", fontSize: "11px", color: "#868e96" }}>
                Precursors at the same position (e.g. different charge states) are stacked slightly offset.
                Modification markers aggregate all supporting precursors of a site; the number is the supporting precursor count.
            </div>
        </div>
    );
}

export default SequenceViewer;