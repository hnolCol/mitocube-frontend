import { useMemo } from "react";
import PropTypes from "prop-types";
import _ from "lodash";
import moment from "moment";
import { scaleTime, scaleLinear } from "@visx/scale";
import { AxisBottom, AxisLeft } from "@visx/axis";
import { LinePath } from "@visx/shape";
import { curveLinear } from "@visx/curve";
import { GridColumns } from "@visx/grid";
import { SVG } from "../../core/charts/SVGHeader";
import { api } from "@/api";
import { useTooltip, useTooltipInPortal } from "@visx/tooltip";
import { localPoint } from "@visx/event";
import { abbreviateNumber } from "@/services/format/number";

const MARGINS = { left: 50, right: 12, top: 10, bottom: 25 };
const STATE_ORDER = [0, 1, 2, 3, 4];

/**
 * @description One stacked area band of the cumulative chart. The band shows the
 * submissions in the given state at that day, stacked bottom-up in the state order.
 */
function StateBand({ path, state_tag, onHover, onLeave }) {
    const { data: stateColor } = api.states.useGetStateColor({ tag: state_tag });
    const { data: stateName } = api.states.useGetStateName({ tag: state_tag });
    return (
        <path
            d={path}
            fill={_.isString(stateColor) ? stateColor : "#cfcfcf"}
            opacity={0.85}
            onMouseMove={(event) => onHover(event, { state_tag, stateName })}
            onMouseLeave={onLeave}
            style={{ cursor: "pointer" }}
        />
    );
}

/**
 * @description Tooltip content of the cumulative chart: the date and the number of
 * submissions in each state on that day.
 */
function CumulativeTooltipContent({ date, counts, stateNames }) {
    return (
        <div>
            <div style={{ fontWeight: 600 }}>{moment(date).format("DD.MM.YYYY")}</div>
            {STATE_ORDER.map((state_tag) => (
                <div key={state_tag}>
                    {_.get(stateNames, state_tag, `State ${state_tag}`)}: {_.get(counts, String(state_tag), 0)}
                </div>
            ))}
        </div>
    );
}

CumulativeTooltipContent.propTypes = {
    date: PropTypes.string.isRequired,
    counts: PropTypes.object.isRequired,
    stateNames: PropTypes.object
}

CumulativeChart.propTypes = {
    cumulative: PropTypes.array.isRequired,
    width: PropTypes.number,
    height: PropTypes.number
}

/**
 * @description History of the number of submissions in each state (up to done) per day,
 * drawn as a stacked area chart over the same time window as the lane plot.
 */
function CumulativeChart({ cumulative = [], width = 900, height = 260 }) {
    const {
        tooltipData, tooltipLeft, tooltipTop, tooltipOpen,
        showTooltip, hideTooltip
    } = useTooltip();
    const { containerRef, TooltipInPortal } = useTooltipInPortal({ detectBounds: true, scroll: true });

    const chartWidth = Math.max(width - MARGINS.left - MARGINS.right, 100);
    const chartHeight = Math.max(height - MARGINS.top - MARGINS.bottom, 50);

    const points = useMemo(() => cumulative.map((row) => ({
        date: moment.utc(row.date).valueOf(),
        counts: row.counts
    })), [cumulative]);

    const yMax = useMemo(() => {
        const totals = points.map((p) => _.sum(_.values(p.counts)));
        return Math.max(_.max(totals) || 0, 1);
    }, [points]);

    const xScale = useMemo(() => scaleTime({
        domain: [_.get(points, [0, "date"], 0), _.get(points, [points.length - 1, "date"], 1)],
        range: [0, chartWidth]
    }), [points, chartWidth]);

    const yScale = useMemo(() => scaleLinear({
        domain: [0, yMax],
        range: [chartHeight, 0],
        nice: true
    }), [yMax, chartHeight]);

    // cum[idx][stateIdx] = sum of the counts of the states 0..stateIdx at point idx
    const cum = useMemo(() => points.map((point) => {
        const row = [];
        STATE_ORDER.forEach((state_tag, stateIdx) => {
            row.push((stateIdx > 0 ? row[stateIdx - 1] : 0) + _.get(point.counts, String(state_tag), 0));
        });
        return row;
    }), [points]);

    const paths = useMemo(() => STATE_ORDER.map((state_tag, stateIdx) => {
        const top = points.map((point, idx) => `${xScale(point.date)},${yScale(cum[idx][stateIdx])}`);
        const bottom = points.map((point, idx) => ({
            x: xScale(point.date),
            y: yScale(stateIdx > 0 ? cum[idx][stateIdx - 1] : 0)
        })).reverse().map((p) => `${p.x},${p.y}`);
        const d = `M${[...top, ...bottom].join(" L")} Z`;
        return { state_tag, d, values: points.map((_, idx) => cum[idx][stateIdx]) };
    }), [cum, points, xScale, yScale]);

    const handleHover = (event, { state_tag, stateName }) => {
        const coords = localPoint(event.target.ownerSVGElement, event);
        const dateValue = xScale.invert(coords.x - MARGINS.left);
        const nearest = _.minBy(points, (p) => Math.abs(p.date - dateValue.valueOf()));
        const stateNames = { [state_tag]: stateName ? _.capitalize(stateName) : `State ${state_tag}` };
        showTooltip({
            tooltipLeft: coords.x,
            tooltipTop: coords.y,
            tooltipData: nearest ? { date: nearest.date, counts: nearest.counts, stateNames } : null
        });
    };

    return (
        <div ref={containerRef}>
            <SVG width={width} height={height} svgID="submission-heartbeat-cumulative" contextMenuEnabled={true}>
                <g transform={`translate(${MARGINS.left}, ${MARGINS.top})`}>
                    <GridColumns
                        scale={xScale}
                        width={chartWidth}
                        height={chartHeight}
                        stroke="#e8e8e8"
                        numTicks={Math.max(Math.floor(chartWidth / 90), 3)}
                    />
                    {paths.map(({ state_tag, d }) => (
                        <StateBand
                            key={state_tag}
                            path={d}
                            state_tag={state_tag}
                            onHover={handleHover}
                            onLeave={hideTooltip}
                        />
                    ))}
                    {paths.map(({ state_tag, values }) => (
                        <LinePath
                            key={`outline-${state_tag}`}
                            data={points}
                            x={(point) => xScale(point.date)}
                            y={(_, idx) => yScale(values[idx])}
                            curve={curveLinear}
                            stroke="#ffffff"
                            strokeWidth={0.6}
                            pointerEvents="none"
                        />
                    ))}
                    <AxisLeft scale={yScale} tickFormat={(v) => abbreviateNumber(v)} />
                    <AxisBottom
                        top={chartHeight}
                        scale={xScale}
                        numTicks={Math.max(Math.floor(chartWidth / 90), 3)}
                        tickFormat={(value) => moment(value).format("DD MMM")}
                    />
                </g>
            </SVG>
            {tooltipOpen && tooltipData ? (
                <TooltipInPortal top={tooltipTop} left={tooltipLeft} style={{ zIndex: 1000 }}>
                    <CumulativeTooltipContent
                        date={tooltipData.date}
                        counts={tooltipData.counts}
                        stateNames={tooltipData.stateNames}
                    />
                </TooltipInPortal>
            ) : null}
        </div>
    );
}

export { CumulativeChart, STATE_ORDER, MARGINS as CUMULATIVE_MARGINS };
