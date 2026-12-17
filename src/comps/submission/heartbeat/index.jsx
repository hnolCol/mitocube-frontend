import { useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import _ from "lodash";
import moment from "moment";
import viz from "@mitocube/viz";
import { Button, ButtonGroup, Card, Spinner, Switch, Callout } from "@blueprintjs/core";
import { downloadSVG } from "@/services/downloads/svg";
import { api } from "@/api";
import { getUserFullName } from "@/services/format/user";
import { usePrefetchStateTexts, usePrefetchSampleStateTexts } from "@/api/orchestrated/states";
import { RestrictedAreaCallout } from "../../core/base/callouts/RestrictedAreaCallout";
import { WithSubmissionTitles } from "./WithSubmissionTitles";
import { ProcessingStateSankey } from "./ProcessingStateSankey";

const CURATOR_ROLE = 3; // must match UserRolesEnum.CURATOR in the backend
const DONE_STATE = 40; // states >= 40 (done, active, published) count as done
const isTerminalState = (state_tag) => state_tag >= DONE_STATE || state_tag < 0; // negative states (awaiting samples, canceled/failed) are terminal as well
const STATE_ORDER = [0, 10, 20, 30, 40];
const CUMULATIVE_STATE_ORDER = [0, 10, 20, 30]; // done and later are excluded: the chart shows the peaks of work
// sample processing states (heartbeat mode "samples"): the terminal endpoints cleaned up
// (60) and on evotip (65) mean the samples are ready for LC-MS
const SAMPLE_STATE_ORDER = [10, 20, 30, 40, 50, 55, 60, 65];
const SAMPLE_CUMULATIVE_STATE_ORDER = [10, 20, 30, 40, 50]; // the terminal endpoints are excluded
const isTerminalSampleState = (state_tag) => state_tag === 60 || state_tag === 65;
const DAY_OPTIONS = [30, 90, 180, 365];
const OVERVIEW_DAYS = 365; // the bottom overview chart always shows the last year
const { HeartbeatLaneChart, HeartbeatCumulativeChart } = viz.charts.heartbeat;

/**
 * @description Formats a timestamp as 12.11.2026 (4 days ago), referencing today.
 */
function getStateChangeDateLabel(timestamp, now) {
    const formatted = moment(timestamp).format("DD.MM.YYYY");
    const days = _.round((now - timestamp) / 86400000);
    if (days < 1) return `${formatted} (today)`;
    return `${formatted} (${days} day${days === 1 ? "" : "s"} ago)`;
}

/**
 * @description Prepares the lane plot rows for the generic viz lane chart: one row per
 * visible submission, with the state segments clipped to the selected time window
 * (ending today) and the markers at the state-change dates. The newest submission is
 * the first row (top).
 */
function getLaneRows(submissions, windowStart, windowEnd, showCompleted, now, isTerminal = isTerminalState) {
    const rows = [];
    for (const submission of submissions) {
        const history = _.isArray(submission.history) ? submission.history : [];
        if (history.length === 0) continue;
        // only submissions whose LAST state is terminal are completed: a submission
        // that reached done and was reopened is open again and its current segment
        // extends to the window end (today)
        const lastEvent = _.last(history);
        const completedAt = isTerminal(lastEvent.state_tag) ? lastEvent.since : null;
        if (history[0].since > windowEnd) continue; // started after the window
        if (_.isNumber(completedAt) && completedAt < windowStart) continue; // finished before the window
        if (!showCompleted && _.isNumber(completedAt) && completedAt <= windowEnd) continue; // completion lies in the window

        const segments = [];
        const markers = [];
        history.forEach((event, idx) => {
            const end = Math.min(idx + 1 < history.length ? history[idx + 1].since : windowEnd, windowEnd);
            if (event.since > windowEnd || end <= event.since || end <= windowStart) return;
            const isDone = isTerminal(event.state_tag);
            segments.push({ state_tag: event.state_tag, start: event.since, end, faded: isDone });
            if (event.since >= windowStart && event.since <= windowEnd) {
                markers.push({ state_tag: event.state_tag, since: event.since, faded: isDone });
            }
        });
        if (segments.length === 0) continue;
        rows.push({
            key: submission.submission_tag,
            tag: submission.submission_tag,
            user_tag: submission.user_tag,
            sample_count: submission.sample_count,
            value: submission.sample_count,
            segments,
            markers,
            history: history.map((event, idx) => {
                const until = idx + 1 < history.length ? history[idx + 1].since : now;
                const durationDays = Math.max((until - event.since) / 86400000, 0);
                return {
                    state_tag: event.state_tag,
                    since: event.since,
                    dateLabel: getStateChangeDateLabel(event.since, now),
                    durationLabel: `${_.round(durationDays)} day${_.round(durationDays) === 1 ? "" : "s"}`,
                    durationDays: _.round(durationDays, 1)
                };
            })
        });
    }
    return rows;
}

/**
 * @description Legend entry for one submission state: a circle in the state color and
 * the state name (names and colors are prefetched by the view).
 */
function StateLegendEntry({ state_tag, colorOf, nameOf, selected = false, onClick = undefined }) {
    return (
        <Button
            small
            minimal
            active={selected}
            disabled={!_.isFunction(onClick)}
            onClick={() => onClick(state_tag)}
            style={{ gap: "0.3rem" }}
        >
            <span
                style={{
                    width: "10px", height: "10px", borderRadius: "50%",
                    backgroundColor: colorOf(state_tag),
                    display: "inline-block"
                }}
            />
            {_.capitalize(nameOf(state_tag) || `State ${state_tag}`)}
            {selected ? " (filtered)" : ""}
        </Button>
    );
}

StateLegendEntry.propTypes = {
    state_tag: PropTypes.number.isRequired,
    colorOf: PropTypes.func.isRequired,
    nameOf: PropTypes.func.isRequired,
    selected: PropTypes.bool,
    onClick: PropTypes.func
}

/**
 * @description Small download button that exports the chart svg with the given id as an
 * svg file, like the SVGHeader download of the other charts.
 */
function ChartDownloadButton({ svgID, fileName }) {
    return (
        <div className="flex" style={{ justifyContent: "flex-end", padding: "0.1rem 0.5rem 0" }}>
            <Button
                small
                minimal
                icon="download"
                text="SVG"
                onClick={() => downloadSVG(document.getElementById(svgID), fileName)}
            />
        </div>
    );
}

ChartDownloadButton.propTypes = {
    svgID: PropTypes.string.isRequired,
    fileName: PropTypes.string
}

/**
 * @description Resolves the submission owner (fetched on demand by tag) and their
 * research group (via the owner's research group tags), like MinimalUserIcon.
 */
function OwnerLabel({ user_tag }) {
    const { data: user } = api.users.core.useGetPublicUserByTag(
        { tag: user_tag }, { enabled: _.isString(user_tag), staleTime: 300000 }
    );
    const groupTag = _.first(_.compact(_.castArray(user?.research_group_tags ?? [])))
    const { data: researchGroup } = api.researchgroups.useGetResearchGroupByTag(
        { tag: groupTag }, { enabled: _.isString(groupTag), staleTime: 600000 }
    );
    if (!_.isString(user_tag)) return null;
    const fullName = _.isObject(user) ? getUserFullName(user) : user_tag;
    const affiliation = _.compact([
        _.isString(researchGroup?.abbreviation) ? researchGroup.abbreviation : researchGroup?.text,
        _.isString(researchGroup?.institute) ? researchGroup.institute : user?.institute
    ]).join(" @ ");
    return <div>{_.join(_.compact([fullName, affiliation]), " · ")}</div>;
}

OwnerLabel.propTypes = { user_tag: PropTypes.string }

/**
 * @description One state row of the lane tooltip: a colored circle, the state name
 * and the state-change date with the time gone from today (e.g. 14 Nov 2026 - 16.5 d ago).
 */
function TooltipStateRow({ event, isCurrent, colorOf, nameOf }) {
    return (
        <div className="flex center-items" style={{ gap: "0.4rem" }}>
            <span
                style={{
                    width: "9px", height: "9px", borderRadius: "50%",
                    backgroundColor: colorOf(event.state_tag), flexShrink: 0
                }}
            />
            <span style={{ minWidth: "5.5rem", fontWeight: isCurrent ? 600 : 400 }}>
                {_.capitalize(nameOf(event.state_tag) || `State ${event.state_tag}`)}
            </span>
            <span style={{ color: "#666666" }}>
                {`${moment(event.since).format("DD MMM YYYY")} · ${((Date.now() - event.since) / 86400000).toFixed(1)} d ago`}
            </span>
        </div>
    );
}

TooltipStateRow.propTypes = {
    event: PropTypes.object.isRequired,
    isCurrent: PropTypes.bool,
    colorOf: PropTypes.func.isRequired,
    nameOf: PropTypes.func.isRequired
}

/**
 * @description Tooltip content of a lane, styled as a small card: the submission
 * title (resolved from the prefetched title map by tag, as everywhere else in the
 * app), the sample count, the owner and research group, one row per state change
 * with its date and the time gone from today, and the queue wait and turnaround.
 */
function LaneTooltipContent({ datum, submissionTitleMap, nameOf, colorOf }) {
    const { row } = datum;
    const title = submissionTitleMap.get(row.tag);
    const history = _.isArray(row.history) ? row.history : [];
    const queueWait = _.get(history.find((event) => event.state_tag === 0), "durationDays", null);
    const doneAt = _.get(history.find((event) => isTerminalState(event.state_tag)), "since", null);
    const turnaround = _.isFinite(doneAt) && history.length > 0
        ? _.round((doneAt - history[0].since) / 86400000, 1)
        : null;
    return (
        <div
            style={{
                background: "#ffffff", borderRadius: "3px", padding: "0.5rem 0.75rem",
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.15)", fontSize: "0.8rem",
                minWidth: "320px", display: "flex", flexDirection: "column", gap: "0.15rem"
            }}
        >
            <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{_.isString(title) ? title : row.tag}</div>
            {_.isFinite(row.sample_count) ? <div>{row.sample_count} samples</div> : null}
            {_.isString(row.user_tag) ? <OwnerLabel user_tag={row.user_tag} /> : null}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.15rem", marginTop: "0.25rem" }}>
                {history.map((event, idx) => (
                    <TooltipStateRow
                        key={idx}
                        event={event}
                        isCurrent={idx === history.length - 1}
                        colorOf={colorOf}
                        nameOf={nameOf}
                    />
                ))}
            </div>
            {_.isFinite(queueWait) || _.isFinite(turnaround) ? (
                <div style={{ color: "#666666", marginTop: "0.25rem" }}>
                    {_.join(_.compact([
                        _.isFinite(queueWait) ? `queue wait ${queueWait} d` : null,
                        _.isFinite(turnaround) ? `turnaround ${turnaround} d` : null
                    ]), " · ")}
                </div>
            ) : null}
        </div>
    );
}

LaneTooltipContent.propTypes = {
    datum: PropTypes.object.isRequired,
    submissionTitleMap: PropTypes.object.isRequired,
    nameOf: PropTypes.func.isRequired,
    colorOf: PropTypes.func.isRequired
}

/**
 * @description Tooltip content of the cumulative chart: the date and the number of
 * submissions in each state (up to done) on that day.
 */
function CumulativeTooltipContent({ datum, nameOf, cumulativeStateOrder = CUMULATIVE_STATE_ORDER }) {
    return (
        <div>
            <div style={{ fontWeight: 600 }}>{moment(datum.date).format("DD.MM.YYYY")}</div>
            {cumulativeStateOrder.map((state_tag) => (
                <div key={state_tag}>
                    {_.capitalize(nameOf(state_tag) || `State ${state_tag}`)}: {_.get(datum.counts, String(state_tag), 0)}
                </div>
            ))}
        </div>
    );
}

CumulativeTooltipContent.propTypes = {
    datum: PropTypes.object.isRequired,
    nameOf: PropTypes.func.isRequired
}

SubmissionHeartbeatView.propTypes = {
    laneRows: PropTypes.array.isRequired,
    minRows: PropTypes.number,
    cumulative: PropTypes.array,
    days: PropTypes.number,
    windowStart: PropTypes.number,
    windowEnd: PropTypes.number,
    showCompleted: PropTypes.bool,
    sizeBySampleCount: PropTypes.bool,
    onBrushEnd: PropTypes.func,
    selectedState: PropTypes.number,
    onSelectedStateChange: PropTypes.func,
    submissionTitleMap: PropTypes.object,
    areTitlesReady: PropTypes.bool,
    stateTextsHook: PropTypes.func,
    cumulativeStateOrder: PropTypes.array
}

/**
 * @description Inner view rendering the charts: the generic viz heartbeat charts with
 * the prefetched state names/colors and submission titles passed in. The charts fill
 * the full width of the chart area (measured via a ResizeObserver, like the other
 * full-width charts of the app).
 */
function SubmissionHeartbeatView({
    laneRows = [],
    minRows = undefined,
    cumulative = [],
    days = 180,
    windowStart = undefined,
    windowEnd = undefined,
    showCompleted = false,
    sizeBySampleCount = false,
    onBrushEnd = undefined,
    selectedState = null,
    onSelectedStateChange = undefined,
    submissionTitleMap = new Map(),
    areTitlesReady = false,
    stateTextsHook = usePrefetchStateTexts,
    cumulativeStateOrder = CUMULATIVE_STATE_ORDER
}) {
    // prefetch the texts of the main states and of every state actually present in
    // the lanes (e.g. paused or canceled submissions)
    const stateTags = useMemo(() => _.uniq([
        ...STATE_ORDER,
        ...laneRows.flatMap((row) => [
            ..._.map(row.segments, "state_tag"),
            ..._.map(row.markers, "state_tag")
        ])
    ]).sort((a, b) => a - b), [laneRows]);
    const { isReady, nameOf, colorOf } = stateTextsHook(stateTags);
    const now = useMemo(() => Date.now(), []);
    // time domain of the top plot: exactly the visualized window - the right margin
    // of the chart provides the breathing room at the today edge, so the axis ends
    // exactly at today like the plotted segments
    const domain = useMemo(() => {
        const start = _.isFinite(windowStart) ? windowStart : now - days * 86400000;
        const end = _.isFinite(windowEnd) ? windowEnd : now;
        return [start, end];
    }, [windowStart, windowEnd, now, days]);
    // the bottom overview chart always shows the last year
    const overviewDomain = useMemo(() => [now - OVERVIEW_DAYS * 86400000, now], [now]);
    // two lines per tick: the time gone from today (bold, first line) above the
    // date in normal weight - the charts render the first line bold
    const tickFormat = (value) => {
        const label = moment(value).format("DD MMM");
        const days = _.round((now - value) / 86400000);
        const ago = days < 1 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`;
        return `${ago}\n${label}`;
    };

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

    const chartWidth = Math.max(chartAreaWidth || 600, 400)

    // the measured chart area div must always render (also while the state texts are
    // loading) so the ResizeObserver attaches to it and the width is correct from the
    // first render on
    return (
        <div ref={chartAreaRef}>
            {!isReady ? <Spinner /> : <>
            <div className="flex flex--wrap center-items" style={{ gap: "0.75rem", marginBottom: "0.75rem" }}>
                {stateTags.map((state_tag) => (
                    <StateLegendEntry
                        key={state_tag}
                        state_tag={state_tag}
                        colorOf={colorOf}
                        nameOf={nameOf}
                        selected={selectedState === state_tag}
                        onClick={_.isFunction(onSelectedStateChange)
                            ? (tag) => onSelectedStateChange(selectedState === tag ? null : tag)
                            : undefined}
                    />
                ))}
            </div>
            <Card style={{ marginBottom: "0.75rem", padding: "0.5rem" }}>
                <ChartDownloadButton svgID="heartbeat-lane" fileName="submission-heartbeat.svg" />
                <HeartbeatLaneChart
                    rows={laneRows}
                    minRows={minRows}
                    width={chartWidth}
                    days={days}
                    domain={domain}
                    windowStart={windowStart}
                    windowEnd={windowEnd}
                    sizeBySampleCount={sizeBySampleCount}
                    colorOf={colorOf}
                    tickFormat={tickFormat}
                    renderTooltip={(datum) => (
                        <LaneTooltipContent
                            datum={datum}
                            submissionTitleMap={submissionTitleMap}
                            nameOf={nameOf}
                            colorOf={colorOf}
                        />
                    )}
                />
            </Card>
            <h4>Submission overview (last {OVERVIEW_DAYS} days)</h4>
            <p>History of the number of submissions in each open state at a given day, showing the peaks of work. The x axis always spans the last {OVERVIEW_DAYS} days; the highlighted rectangle marks the time frame shown in the plot above - drag a new one to change it.</p>
            <Card style={{ padding: "0.5rem" }}>
                <ChartDownloadButton svgID="heartbeat-cumulative" fileName="submission-heartbeat-overview.svg" />
                <HeartbeatCumulativeChart
                    cumulative={cumulative}
                    width={chartWidth}
                    domain={overviewDomain}
                    selection={[windowStart, windowEnd]}
                    stateOrder={cumulativeStateOrder}
                    colorOf={colorOf}
                    tickFormat={tickFormat}
                    onBrushEnd={onBrushEnd}
                    renderTooltip={(datum) => <CumulativeTooltipContent datum={datum} nameOf={nameOf} cumulativeStateOrder={cumulativeStateOrder} />}
                />
            </Card>
            {areTitlesReady ? null : <div style={{ fontSize: "0.75rem", color: "#999999" }}>Loading submission titles ...</div>}
            </>}
        </div>
    );
}

SubmissionHeartbeat.propTypes = {
    userRole: PropTypes.number
}

function SubmissionHeartbeat({ userRole = 0 }) {
    const [days, setDays] = useState(180);
    const [showCompleted, setShowCompleted] = useState(false);
    const [selectedState, setSelectedState] = useState(null);
    const [sizeBySampleCount, setSizeBySampleCount] = useState(false);
    const [brushedDomain, setBrushedDomain] = useState(null);
    // the heartbeat can either track the states of the submissions or the processing
    // states of the samples (wet-lab processing between submitted and processed)
    const [mode, setMode] = useState("submissions");
    const isSampleMode = mode === "samples";
    const isFlowMode = mode === "flows";

    const isCurator = _.isNumber(userRole) && userRole >= CURATOR_ROLE;
    const { data, isLoading, isError, error } = api.stats.submissionDurations.useGetSubmissionHeartbeat(
        { days: OVERVIEW_DAYS }, { enabled: isCurator && !isSampleMode && !isFlowMode, staleTime: 0 }
    );
    const {
        data: sampleData,
        isLoading: isSampleDataLoading,
        isError: isSampleDataError,
        error: sampleDataError
    } = api.samples.processingStates.useGetSampleProcessingStateHeartbeat(
        { days: OVERVIEW_DAYS }, { enabled: isCurator && isSampleMode, staleTime: 0 }
    );


    const isTerminalForMode = isSampleMode ? isTerminalSampleState : isTerminalState;
    // both modes provide the same heartbeat shape; the sample entries are mapped onto
    // the row structure of the submissions (one row per sample)
    const activeData = isSampleMode ? sampleData : data;
    const activeEntries = useMemo(() => {
        const entries = _.get(activeData, isSampleMode ? "samples" : "submissions", []);
        if (!_.isArray(entries)) return [];
        if (!isSampleMode) return entries;
        return entries.map((sample) => ({
            submission_tag: sample.sample_tag,
            user_tag: null,
            sample_count: 1,
            history: _.isArray(sample.history) ? sample.history : []
        }));
    }, [activeData, isSampleMode]);

    const now = useMemo(() => Date.now(), [activeData]);
    // the visualized window: the selected day window ending today, or the brushed range
    const windowStart = useMemo(
        () => (brushedDomain ? brushedDomain[0] : now - days * 86400000),
        [brushedDomain, now, days]
    );
    const windowEnd = useMemo(
        () => (brushedDomain ? brushedDomain[1] : now),
        [brushedDomain, now]
    );
    const laneRows = useMemo(
        () => getLaneRows(activeEntries, windowStart, windowEnd, showCompleted, now, isTerminalForMode),
        [activeEntries, windowStart, windowEnd, showCompleted, now, isTerminalForMode]
    );
    // the lane plot can be filtered to the submissions whose state at the end of the
    // visualized window is the selected state (clicking a legend entry)
    const visibleLaneRows = useMemo(() => {
        if (!_.isFinite(selectedState)) return laneRows;
        return laneRows.filter((row) => {
            const lastEventInWindow = _.last((row.history || []).filter((event) => event.since <= windowEnd));
            return _.get(lastEventInWindow, "state_tag") === selectedState;
        });
    }, [laneRows, selectedState, windowEnd]);
    const laneTags = useMemo(() => visibleLaneRows.map((row) => row.tag), [visibleLaneRows]);
    // average time in days from submission to the first done (or later) state
    const { averageDaysToDoneDatabase, averageDaysToDoneWindow } = useMemo(() => {
        const databaseDurations = [];
        const windowDurations = [];
        activeEntries.forEach((entry) => {
            const history = _.isArray(entry.history) ? entry.history : [];
            const start = _.get(history, [0, "since"]);
            const doneAt = _.get(history.find((event) => isTerminalForMode(event.state_tag)), "since");
            if (!_.isFinite(start) || !_.isFinite(doneAt)) return;
            const durationDays = (doneAt - start) / 86400000;
            databaseDurations.push(durationDays);
            if (doneAt >= windowStart && doneAt <= windowEnd + 86400000) {
                windowDurations.push(durationDays);
            }
        });
        const mean = (values) => values.length > 0 ? _.round(_.mean(values), 1) : null;
        return { averageDaysToDoneDatabase: mean(databaseDurations), averageDaysToDoneWindow: mean(windowDurations) };
    }, [activeEntries, windowStart, windowEnd, isTerminalForMode]);
    const cumulative = useMemo(() => {
        const rows = (_.isArray(activeData?.cumulative) ? activeData.cumulative : []).map(
            (row) => ({ date: moment.utc(row.date).valueOf(), counts: row.counts })
        );
        // extend the last day to now so the stacked area ends exactly at today
        // like the lane plot, instead of at the last UTC midnight
        if (rows.length > 0) {
            const last = _.last(rows);
            const now = Date.now();
            if (last.date < now) rows.push({ date: now, counts: last.counts });
        }
        return rows;
    }, [data]);

    if (!isCurator) {
        return <RestrictedAreaCallout nounPlural="submission heartbeat" operations="it" />
    }

    return (
        <div className="div--expand" style={{ padding: "1rem", overflowY: "auto" }}>
            <h3>{isFlowMode ? "Processing Flows" : isSampleMode ? "Sample Processing Heartbeat" : "Submission Heartbeat"}</h3>
            <p>
                {isFlowMode
                    ? "Facility-wide flow diagram (Sankey) of the sample processing states: where the samples enter the pipeline, how the cohort splits across the steps and the two terminal endpoints (cleaned up solution vs Evotips), where time is spent and where re-work happens."
                    : isSampleMode
                    ? "Time trajectory of the samples and the time they stay in each processing state (the wet-lab processing between submitted and processed). The x axis ends today; hovering a segment shows the date the state was changed (referenced to today). The newest sample is at the top. Drag a rectangle on the bottom chart to visualize a specific time frame in both plots."
                    : `Time trajectory of the submissions and the time they stay in each submission state. The x axis ends today; hovering a segment shows the date the state was changed (referenced to today). The newest submission is at the top. Drag a rectangle on the bottom chart to visualize a specific time frame in both plots.`}
            </p>

            <div className="flex flex--wrap center-items" style={{ gap: "1rem", marginBottom: "0.75rem" }}>
                <ButtonGroup>
                    <Button small active={mode === "submissions"} onClick={() => setMode("submissions")}>Submissions</Button>
                    <Button small active={mode === "samples"} onClick={() => setMode("samples")}>Sample processing</Button>
                    <Button small active={mode === "flows"} onClick={() => setMode("flows")}>Processing flows</Button>
                </ButtonGroup>
                {isFlowMode ? null : <span className="flex center-items" style={{ gap: "0.4rem" }}>
                    Time window
                    <ButtonGroup>
                        {DAY_OPTIONS.map((d) => (
                            <Button
                                key={d}
                                small
                                active={days === d && _.isNull(brushedDomain)}
                                onClick={() => { setDays(d); setBrushedDomain(null); }}
                            >
                                {`${d}d`}
                            </Button>
                        ))}
                    </ButtonGroup>
                </span>}
                {isFlowMode ? null : _.isArray(brushedDomain) ? (
                    <Button small icon="zoom-to-fit" text="Reset zoom" onClick={() => setBrushedDomain(null)} />
                ) : null}
                {isFlowMode ? null : <Switch
                    label="Show completed projects"
                    checked={showCompleted}
                    onChange={(event) => setShowCompleted(event.currentTarget.checked)}
                />}
                {isFlowMode ? null : <Switch
                    label="Circle size = sample count"
                    checked={sizeBySampleCount}
                    onChange={(event) => setSizeBySampleCount(event.currentTarget.checked)}
                />}
            </div>

            {isFlowMode ? (
                <ProcessingStateSankey userRole={userRole} />
            ) : (
                <>
            <Card style={{ marginBottom: "0.75rem", padding: "0.5rem" }}>
                <div className="flex flex--wrap center-items" style={{ gap: "2rem" }}>
                    <div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 600 }}>{_.isFinite(activeData?.[isSampleMode ? "total_samples" : "total_submissions"]) ? activeData[isSampleMode ? "total_samples" : "total_submissions"] : "—"}</div>
                        <div>{isSampleMode ? "total samples with processing states" : "total submissions in the database"}</div>
                    </div>
                    <div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 600 }}>{averageDaysToDoneDatabase !== null ? `${averageDaysToDoneDatabase} d` : "—"}</div>
                        <div>{isSampleMode ? "average processing time from arrival to ready (database)" : "average time from submission to done (database)"}</div>
                    </div>
                    <div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 600 }}>{averageDaysToDoneWindow !== null ? `${averageDaysToDoneWindow} d` : "—"}</div>
                        <div>{isSampleMode ? "average processing time from arrival to ready (finished in the window)" : "average time from submission to done (finished in the window)"}</div>
                    </div>
                    <div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 600 }}>{visibleLaneRows.length}</div>
                        <div>{isSampleMode ? "samples shown in the time window" : "shown in the time window"}{_.isFinite(selectedState) ? " (state filtered)" : ""}</div>
                    </div>
                </div>
            </Card>

            {isLoading || isSampleDataLoading ? <Spinner /> : null}
            {isError || isSampleDataError ? (
                <Callout intent="danger" title="Could not load the heartbeat data">
                    {_.get(isSampleMode ? sampleDataError : error, "message", "")}
                </Callout>
            ) : null}

            {activeEntries.length > 0 ? (
                isSampleMode ? (
                    <SubmissionHeartbeatView
                        {...{
                            laneRows: visibleLaneRows,
                            minRows: laneRows.length,
                            cumulative,
                            days,
                            windowStart,
                            windowEnd,
                            showCompleted,
                            sizeBySampleCount,
                            onBrushEnd: setBrushedDomain,
                            selectedState,
                            onSelectedStateChange: setSelectedState,
                            stateTextsHook: usePrefetchSampleStateTexts,
                            cumulativeStateOrder: SAMPLE_CUMULATIVE_STATE_ORDER
                        }}
                    />
                ) : (
                    <WithSubmissionTitles
                        Component={SubmissionHeartbeatView}
                        submission_tags={laneTags}
                        {...{
                            laneRows: visibleLaneRows,
                            minRows: laneRows.length,
                            cumulative,
                            days,
                            windowStart,
                            windowEnd,
                            showCompleted,
                            sizeBySampleCount,
                            onBrushEnd: setBrushedDomain,
                            selectedState,
                            onSelectedStateChange: setSelectedState
                        }}
                    />
                )
            ) : null}
                </>
            )}
        </div>
    );
}
export default SubmissionHeartbeat;
