import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { scaleLinear, scaleOrdinal } from "@visx/scale";
import { LinePath } from "@visx/shape";
import { AxisBottom, AxisLeft } from "@visx/axis";
import { GridRows, GridColumns } from "@visx/grid";
import { Group } from "@visx/group";
import { localPoint } from "@visx/event";
import { getColorPalette } from "@mitocube/viz/src/colors/palette";

const MARGIN = { top: 16, right: 20, bottom: 52, left: 56 };

/** Tracks the rendered width of an element so the plot fills its column. */
function useElementWidth(initialWidth) {
    const ref = useRef(null);
    const [width, setWidth] = useState(initialWidth);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const initial = Math.floor(el.getBoundingClientRect().width);
        if (initial > 0) setWidth(initial);
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(entries => {
            const w = Math.floor(entries[0].contentRect.width);
            if (w > 0) setWidth(w);
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    return [ref, width];
}

/**
 * PrecursorIntensityPlot - Visualizes precursor intensities across samples using @visx.
 *
 * Responsive: fills the width of its container (`width` is only the initial/fallback width).
 * Receives intensity data via the WithPrecursorIntensities prefetch wrapper.
 *
 * @param {Object} props
 * @param {string[]} props.selectedPrecursorTags - Array of precursor tags to display
 * @param {string} [props.hoverPrecursorTag] - Currently hovered precursor tag for highlighting
 * @param {Object} props.intensityData - { precursor_tag: { tag, sequence?, intensities: { sample_tag: number } } }
 * @param {string[]} [props.sampleTags] - Array of sample tags in display order
 * @param {number} [props.width=400] - Initial width in pixels before measuring
 * @param {number} [props.height=320] - Plot height in pixels (legend is rendered below)
 * @param {Function} [props.onPrecursorHover] - (precursorTag | null) => void
 */
function PrecursorIntensityPlot({
    selectedPrecursorTags = [],
    hoverPrecursorTag = null,
    intensityData = {},
    sampleTags = [],
    width = 400,
    height = 320,
    onPrecursorHover
}) {
    const [containerRef, measuredWidth] = useElementWidth(width);
    const [tooltip, setTooltip] = useState(null);

    const plotWidth = Math.max(measuredWidth, 240);
    const innerWidth = plotWidth - MARGIN.left - MARGIN.right;
    const innerHeight = height - MARGIN.top - MARGIN.bottom;

    const allSampleTags = useMemo(() => {
        if (sampleTags.length > 0) return sampleTags;
        const samples = new Set();
        Object.values(intensityData).forEach(d => {
            if (d?.intensities && typeof d.intensities === "object") {
                Object.keys(d.intensities).forEach(s => samples.add(s));
            }
        });
        return Array.from(samples).sort();
    }, [intensityData, sampleTags]);

    const validPrecursors = useMemo(
        () => selectedPrecursorTags.filter(tag => intensityData[tag]?.intensities),
        [selectedPrecursorTags, intensityData]
    );

    const seriesByTag = useMemo(() => {
        const out = {};
        validPrecursors.forEach(tag => {
            const ints = intensityData[tag].intensities;
            out[tag] = allSampleTags.map(s => (Number.isFinite(ints[s]) ? ints[s] : null));
        });
        return out;
    }, [validPrecursors, intensityData, allSampleTags]);

    const xScale = useMemo(() => scaleLinear({
        domain: [0, Math.max(allSampleTags.length - 1, 1)],
        range: [12, innerWidth - 12]
    }), [allSampleTags.length, innerWidth]);

    const xTickValues = useMemo(() => {
        const maxTicks = Math.max(2, Math.floor(innerWidth / 40));
        const step = Math.max(1, Math.ceil(allSampleTags.length / maxTicks));
        return allSampleTags.map((_, i) => i).filter(i => i % step === 0);
    }, [allSampleTags, innerWidth]);

    const yScale = useMemo(() => {
        const values = Object.values(seriesByTag).flat().filter(v => v !== null);
        if (values.length === 0) return scaleLinear({ domain: [0, 1], range: [innerHeight, 0] });
        const min = Math.min(...values);
        const max = Math.max(...values);
        const padding = (max - min) * 0.1 || 1;
        return scaleLinear({ domain: [min - padding, max + padding], range: [innerHeight, 0], nice: true });
    }, [seriesByTag, innerHeight]);

    const colorScale = useMemo(() => scaleOrdinal({
        domain: validPrecursors,
        range: getColorPalette(validPrecursors.length || 1)
    }), [validPrecursors]);

    const hoverActive = hoverPrecursorTag !== null && validPrecursors.includes(hoverPrecursorTag);

    // Draw the hovered series last so it sits on top
    const drawOrder = useMemo(() => {
        if (!hoverActive) return validPrecursors;
        return [...validPrecursors.filter(t => t !== hoverPrecursorTag), hoverPrecursorTag];
    }, [validPrecursors, hoverActive, hoverPrecursorTag]);

    const handleMouseMove = (event, precursorTag) => {
        const point = localPoint(event); // svg coordinates (includes margin)
        if (!point) return;
        const idx = Math.round(xScale.invert(point.x - MARGIN.left));
        if (idx < 0 || idx >= allSampleTags.length) return;
        const value = seriesByTag[precursorTag]?.[idx];
        if (value === null || value === undefined) return;
        setTooltip({
            precursorTag,
            sampleTag: allSampleTags[idx],
            intensity: value,
            sequence: intensityData[precursorTag]?.sequence || precursorTag,
            left: MARGIN.left + xScale(idx),
            top: MARGIN.top + yScale(value)
        });
    };

    const handleEnter = (tag) => onPrecursorHover?.(tag);
    const handleLeave = () => {
        setTooltip(null);
        onPrecursorHover?.(null);
    };

    return (
        <div
            ref={containerRef}
            style={{ width: "100%", minWidth: 0, maxWidth: "100%", overflow: "hidden", position: "relative" }}
        >
            {validPrecursors.length === 0 ? (
                <div
                    style={{
                        height,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "4px",
                        border: "1px dashed #ced4da",
                        borderRadius: "6px",
                        backgroundColor: "#fafbfc",
                        color: "#868e96",
                        fontSize: "13px",
                        textAlign: "center",
                        padding: "0 1rem",
                        boxSizing: "border-box"
                    }}
                >
                    <div style={{ fontWeight: 600, color: "#6c757d" }}>No precursors selected</div>
                    <div>Click precursors in the sequence to compare their intensities</div>
                </div>
            ) : (
                <>
                    <svg width={plotWidth} height={height} style={{ display: "block", maxWidth: "100%" }}>
                        <GridRows
                            scale={yScale}
                            width={innerWidth}
                            left={MARGIN.left}
                            top={MARGIN.top}
                            stroke="#e9ecef"
                            strokeDasharray="2,2"
                        />
                        <GridColumns
                            scale={xScale}
                            height={innerHeight}
                            left={MARGIN.left}
                            top={MARGIN.top}
                            tickValues={xTickValues}
                            stroke="#e9ecef"
                            strokeDasharray="2,2"
                        />

                        <AxisBottom
                            scale={xScale}
                            top={MARGIN.top + innerHeight}
                            left={MARGIN.left}
                            tickValues={xTickValues}
                            tickFormat={(i) => String(i + 1).padStart(2, "0")}
                            label="Samples"
                            labelOffset={14}
                            stroke="#adb5bd"
                            tickStroke="#adb5bd"
                            labelProps={{ fontSize: 12, fill: "#495057", textAnchor: "middle" }}
                            tickLabelProps={{ fontSize: 10, fill: "#6c757d", textAnchor: "middle" }}
                        />
                        <AxisLeft
                            scale={yScale}
                            left={MARGIN.left}
                            top={MARGIN.top}
                            numTicks={6}
                            label="log2 intensity"
                            labelOffset={34}
                            stroke="#adb5bd"
                            tickStroke="#adb5bd"
                            labelProps={{ fontSize: 12, fill: "#495057", textAnchor: "middle" }}
                            tickLabelProps={{ fontSize: 10, fill: "#6c757d", textAnchor: "end", dx: -4, dy: 3 }}
                        />

                        <Group top={MARGIN.top} left={MARGIN.left}>
                            {drawOrder.map(tag => {
                                const color = colorScale(tag);
                                const isHovered = hoverPrecursorTag === tag;
                                const opacity = isHovered ? 1 : hoverActive ? 0.2 : 0.85;
                                const points = seriesByTag[tag]
                                    .map((v, i) => (v === null ? null : { x: xScale(i), y: yScale(v) }))
                                    .filter(Boolean);
                                return (
                                    <Group key={`precursor-line-${tag}`}>
                                        {points.length > 1 && (
                                            <LinePath
                                                data={points}
                                                x={d => d.x}
                                                y={d => d.y}
                                                stroke={color}
                                                strokeWidth={isHovered ? 3 : 2}
                                                strokeOpacity={opacity}
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                style={{ cursor: "pointer" }}
                                                onMouseMove={(e) => handleMouseMove(e, tag)}
                                                onMouseEnter={() => handleEnter(tag)}
                                                onMouseLeave={handleLeave}
                                            />
                                        )}
                                        {points.map((p, i) => (
                                            <circle
                                                key={`point-${tag}-${i}`}
                                                cx={p.x}
                                                cy={p.y}
                                                r={isHovered ? 5 : 3.5}
                                                fill={color}
                                                fillOpacity={opacity}
                                                stroke="#fff"
                                                strokeWidth={1.5}
                                                style={{ cursor: "pointer" }}
                                                onMouseMove={(e) => handleMouseMove(e, tag)}
                                                onMouseEnter={() => handleEnter(tag)}
                                                onMouseLeave={handleLeave}
                                            />
                                        ))}
                                    </Group>
                                );
                            })}
                        </Group>
                    </svg>

                    {/* Legend below the plot so long precursor tags are never clipped */}
                    <div
                        style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "6px 14px",
                            padding: `6px 8px 0 ${MARGIN.left}px`,
                            fontSize: "12px"
                        }}
                    >
                        {validPrecursors.map(tag => {
                            const isHovered = hoverPrecursorTag === tag;
                            return (
                                <div
                                    key={`legend-${tag}`}
                                    onMouseEnter={() => handleEnter(tag)}
                                    onMouseLeave={handleLeave}
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "6px",
                                        cursor: "default",
                                        fontFamily: "monospace",
                                        fontWeight: isHovered ? 700 : 400,
                                        opacity: hoverActive && !isHovered ? 0.45 : 1,
                                        transition: "opacity 120ms"
                                    }}
                                >
                                    <span style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: colorScale(tag), flexShrink: 0 }} />
                                    {tag}
                                </div>
                            );
                        })}
                    </div>

                    {tooltip && (
                        <div
                            style={{
                                position: "absolute",
                                top: tooltip.top,
                                left: tooltip.left,
                                transform: tooltip.left > plotWidth - 200
                                    ? "translate(calc(-100% - 12px), -50%)"
                                    : "translate(12px, -50%)",
                                backgroundColor: "white",
                                border: "1px solid #dee2e6",
                                borderRadius: "4px",
                                padding: "6px 10px",
                                boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                                fontSize: "12px",
                                pointerEvents: "none",
                                whiteSpace: "nowrap",
                                zIndex: 1000
                            }}
                        >
                            <div style={{ fontWeight: 700, fontFamily: "monospace" }}>{tooltip.precursorTag}</div>
                            <div>Sample: {tooltip.sampleTag}</div>
                            <div>log2 intensity: {tooltip.intensity.toFixed(2)}</div>
                            <div>
                                Seq: {tooltip.sequence.slice(0, 20)}{tooltip.sequence.length > 20 ? "…" : ""}
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

export default PrecursorIntensityPlot;