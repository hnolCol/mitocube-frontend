import { useMemo } from "react";
import PropTypes from "prop-types";
import _ from "lodash";
import moment from "moment";
import { scaleTime, scaleSqrt } from "@visx/scale";
import { AxisBottom } from "@visx/axis";
import { SVG } from "../../core/charts/SVGHeader";
import { api } from "@/api";
import { useTooltip, useTooltipInPortal } from "@visx/tooltip";
import { localPoint } from "@visx/event";

const MARGINS = { left: 12, right: 12, top: 6, bottom: 25 };
const ROW_HEIGHT = 16;

/**
 * @description One horizontal state segment of one submission lane, colored by the
 * state color. Hovering shows the state-change date (relative to today).
 */
function LaneSegment({ segment, y, barHeight, onHover, onLeave }) {
    const { data: stateColor } = api.states.useGetStateColor({ tag: segment.state_tag });
    const { data: stateName } = api.states.useGetStateName({ tag: segment.state_tag });
    return (
        <rect
            x={segment.x0}
            y={y}
            width={Math.max(segment.x1 - segment.x0, 1)}
            height={barHeight}
            rx={2}
            fill={_.isString(stateColor) ? stateColor : "#cfcfcf"}
            opacity={segment.faded ? 0.4 : 1}
            onMouseMove={(event) => onHover(event, { ...segment, stateName })}
            onMouseLeave={onLeave}
            style={{ cursor: "pointer" }}
        />
    );
}

/**
 * @description Circle marker at a state change, optionally sized by the submission's
 * sample count.
 */
function LaneMarker({ marker, cy, radius, onHover, onLeave }) {
    const { data: stateColor } = api.states.useGetStateColor({ tag: marker.state_tag });
    const { data: stateName } = api.states.useGetStateName({ tag: marker.state_tag });
    return (
        <circle
            cx={marker.cx}
            cy={cy}
            r={radius}
            fill={_.isString(stateColor) ? stateColor : "#cfcfcf"}
            stroke="#ffffff"
            strokeWidth={0.8}
            opacity={marker.faded ? 0.5 : 1}
            onMouseMove={(event) => onHover(event, { ...marker, stateName })}
            onMouseLeave={onLeave}
            style={{ cursor: "pointer" }}
        />
    );
}

/**
 * @description Tooltip content of a lane segment: the submission title (fetched by tag,
 * as everywhere else in the app), the state and the state-change date such as
 * 12.11.2026 (4 days ago).
 */
function LaneTooltipContent({ tooltipData }) {
    const { data: title } = api.submissions.title.useGetSubmissionTitle(
        { tag: tooltipData.tag }, { enabled: _.isString(tooltipData.tag) }
    );
    return (
        <div>
            <div style={{ fontWeight: 600 }}>{_.isString(title) ? title : tooltipData.tag}</div>
            <div>{tooltipData.stateName ? _.capitalize(tooltipData.stateName) : `State ${tooltipData.state_tag}`}</div>
            <div>{tooltipData.dateLabel}</div>
            {_.isFinite(tooltipData.sample_count) ? <div>{tooltipData.sample_count} samples</div> : null}
        </div>
    );
}

LaneTooltipContent.propTypes = { tooltipData: PropTypes.object.isRequired };

/**
 * @description Formats a timestamp as 12.11.2026 (4 days ago), referencing today.
 */
export function getStateChangeDateLabel(timestamp, now) {
    const formatted = moment(timestamp).format("DD.MM.YYYY");
    const days = _.round((now - timestamp) / 86400000);
    if (days < 1) return `${formatted} (today)`;
    return `${formatted} (${days} day${days === 1 ? "" : "s"} ago)`;
}

LaneChart.propTypes = {
    rows: PropTypes.array.isRequired,
    width: PropTypes.number,
    days: PropTypes.number,
    sizeBySampleCount: PropTypes.bool
}

/**
 * @description Lane plot of the submission state trajectories: one lane per submission
 * (newest on top), x axis is time ending today. Each state segment is drawn from the
 * state-change date to the next state change (or today) in the state color, with a
 * circle marker at the state change.
 */
function LaneChart({ rows = [], width = 900, days = 180, sizeBySampleCount = false }) {
    const {
        tooltipData, tooltipLeft, tooltipTop, tooltipOpen,
        showTooltip, hideTooltip
    } = useTooltip();
    const { containerRef, TooltipInPortal } = useTooltipInPortal({ detectBounds: true, scroll: true });

    const now = useMemo(() => Date.now(), []);
    const height = MARGINS.top + MARGINS.bottom + Math.max(rows.length, 1) * ROW_HEIGHT;
    const chartWidth = Math.max(width - MARGINS.left - MARGINS.right, 100);
    const windowStart = now - days * 86400000;

    const xScale = useMemo(() => scaleTime({
        domain: [windowStart, now],
        range: [0, chartWidth]
    }), [chartWidth, now, windowStart]);

    const radiusScale = useMemo(() => {
        const maxSamples = _.get(_.maxBy(rows, "sample_count"), "sample_count", 1);
        return scaleSqrt({ domain: [0, Math.max(maxSamples, 1)], range: [3, 9] });
    }, [rows]);

    const handleHover = (event, datum) => {
        const coords = localPoint(event.target.ownerSVGElement, event);
        showTooltip({
            tooltipLeft: coords.x,
            tooltipTop: coords.y,
            tooltipData: datum
        });
    };

    return (
        <div ref={containerRef}>
            <SVG width={width} height={height} svgID="submission-heartbeat-lane" contextMenuEnabled={true}>
                <g transform={`translate(${MARGINS.left}, ${MARGINS.top})`}>
                    {rows.map((row, rowIdx) => {
                        const y = rowIdx * ROW_HEIGHT;
                        const barHeight = ROW_HEIGHT - 5;
                        const cy = y + barHeight / 2;
                        const radius = sizeBySampleCount && _.isFinite(row.sample_count)
                            ? radiusScale(row.sample_count)
                            : 3.5;
                        return (
                            <g key={row.tag}>
                                {row.segments.map((segment, segmentIdx) => (
                                    <LaneSegment
                                        key={`${row.tag}-${segmentIdx}`}
                                        segment={segment}
                                        y={y}
                                        barHeight={barHeight}
                                        onHover={handleHover}
                                        onLeave={hideTooltip}
                                    />
                                ))}
                                {row.markers.map((marker, markerIdx) => (
                                    <LaneMarker
                                        key={`${row.tag}-marker-${markerIdx}`}
                                        marker={marker}
                                        cy={cy}
                                        radius={radius}
                                        onHover={handleHover}
                                        onLeave={hideTooltip}
                                    />
                                ))}
                            </g>
                        );
                    })}
                    <AxisBottom
                        top={Math.max(rows.length, 1) * ROW_HEIGHT}
                        scale={xScale}
                        numTicks={Math.max(Math.floor(chartWidth / 90), 3)}
                        tickFormat={(value) => moment(value).format("DD MMM")}
                    />
                </g>
            </SVG>
            {tooltipOpen && tooltipData ? (
                <TooltipInPortal top={tooltipTop} left={tooltipLeft} style={{ zIndex: 1000 }}>
                    <LaneTooltipContent tooltipData={tooltipData} />
                </TooltipInPortal>
            ) : null}
        </div>
    );
}

export { LaneChart, ROW_HEIGHT, MARGINS as LANE_MARGINS };
