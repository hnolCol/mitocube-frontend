import { useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import _ from "lodash";
import moment from "moment";
import viz from "@mitocube/viz";
import { Card, HTMLSelect, Spinner, Switch, Callout } from "@blueprintjs/core";
import { api } from "@/api";
import { getUserFullName } from "@/services/format/user";
import { usePrefetchStateTexts } from "@/api/orchestrated/states";
import { RestrictedAreaCallout } from "../../core/base/callouts/RestrictedAreaCallout";
import { WithSubmissionTitles } from "./WithSubmissionTitles";

const CURATOR_ROLE = 3; // must match UserRolesEnum.CURATOR in the backend
const DONE_STATE = 4; // states >= 4 (done, active, published) count as done
const STATE_ORDER = [0, 1, 2, 3, 4];
const CUMULATIVE_STATE_ORDER = [0, 1, 2, 3]; // done and later are excluded: the chart shows the peaks of work
const DAY_OPTIONS = [30, 90, 180, 365];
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
function getLaneRows(submissions, days, showCompleted, now) {
    const windowStart = now - days * 86400000;
    const rows = [];
    for (const submission of submissions) {
        const history = _.isArray(submission.history) ? submission.history : [];
        if (history.length === 0) continue;
        const completedAt = _.get(history.find((event) => event.state_tag >= DONE_STATE), "since", null);
        if (_.isNumber(completedAt) && completedAt < windowStart) continue; // finished before the window
        if (!showCompleted && completedAt !== null) continue; // completed submissions are toggled

        const segments = [];
        const markers = [];
        history.forEach((event, idx) => {
            const end = idx + 1 < history.length ? history[idx + 1].since : now;
            if (event.since > now || end <= event.since || end <= windowStart) return;
            const isDone = event.state_tag >= DONE_STATE;
            segments.push({ state_tag: event.state_tag, start: event.since, end, faded: isDone });
            if (event.since >= windowStart) {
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
                    durationLabel: `${_.round(durationDays)} day${_.round(durationDays) === 1 ? "" : "s"}`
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
function StateLegendEntry({ state_tag, colorOf, nameOf }) {
    return (
        <span className="flex center-items" style={{ gap: "0.3rem" }}>
            <span
                style={{
                    width: "10px", height: "10px", borderRadius: "50%",
                    backgroundColor: colorOf(state_tag),
                    display: "inline-block"
                }}
            />
            {_.capitalize(nameOf(state_tag) || `State ${state_tag}`)}
        </span>
    );
}

StateLegendEntry.propTypes = {
    state_tag: PropTypes.number.isRequired,
    colorOf: PropTypes.func.isRequired,
    nameOf: PropTypes.func.isRequired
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
 * @description Tooltip content of a lane: the submission title (resolved from the
 * prefetched title map by tag, as everywhere else in the app), the hovered state
 * with its change date such as 12.11.2026 (4 days ago) and duration, the owner and
 * research group, the sample count and the full history of the state changes with
 * their durations.
 */
function LaneTooltipContent({ datum, submissionTitleMap, nameOf }) {
    const { row, segment } = datum;
    const title = submissionTitleMap.get(row.tag);
    const currentState = _.last(row.history);
    return (
        <div style={{ maxWidth: "420px" }}>
            <div style={{ fontWeight: 600 }}>{_.isString(title) ? title : row.tag}</div>
            {_.isFinite(row.sample_count) ? <div>{row.sample_count} samples</div> : null}
            {_.isString(row.user_tag) ? <OwnerLabel user_tag={row.user_tag} /> : null}
            {_.isObject(segment) ? (
                <div style={{ marginTop: "0.25rem" }}>
                    <div>
                        {_.capitalize(nameOf(segment.state_tag) || `State ${segment.state_tag}`)}{" "}
                        since {getStateChangeDateLabel(segment.start, Date.now())}
                    </div>
                </div>
            ) : null}
            {_.isArray(row.history) && row.history.length > 0 ? (
                <div style={{ marginTop: "0.25rem" }}>
                    <div style={{ fontWeight: 600 }}>State changes:</div>
                    {row.history.map((event, idx) => (
                        <div key={idx}>
                            {`- ${_.capitalize(nameOf(event.state_tag) || `State ${event.state_tag}`)} `}
                            {`from ${event.dateLabel} for ${event.durationLabel}`}
                            {_.isObject(currentState) && idx === row.history.length - 1 ? " (current)" : ""}
                        </div>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

LaneTooltipContent.propTypes = {
    datum: PropTypes.object.isRequired,
    submissionTitleMap: PropTypes.object.isRequired,
    nameOf: PropTypes.func.isRequired
}

/**
 * @description Tooltip content of the cumulative chart: the date and the number of
 * submissions in each state (up to done) on that day.
 */
function CumulativeTooltipContent({ datum, nameOf }) {
    return (
        <div>
            <div style={{ fontWeight: 600 }}>{moment(datum.date).format("DD.MM.YYYY")}</div>
            {CUMULATIVE_STATE_ORDER.map((state_tag) => (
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
    cumulative: PropTypes.array,
    days: PropTypes.number,
    showCompleted: PropTypes.bool,
    sizeBySampleCount: PropTypes.bool,
    submissionTitleMap: PropTypes.object,
    areTitlesReady: PropTypes.bool
}

/**
 * @description Inner view rendering the charts: the generic viz heartbeat charts with
 * the prefetched state names/colors and submission titles passed in. The charts fill
 * the full width of the chart area (measured via a ResizeObserver, like the other
 * full-width charts of the app).
 */
function SubmissionHeartbeatView({
    laneRows = [],
    cumulative = [],
    days = 180,
    showCompleted = false,
    sizeBySampleCount = false,
    submissionTitleMap = new Map(),
    areTitlesReady = false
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
    const { isReady, nameOf, colorOf } = usePrefetchStateTexts(stateTags);
    const now = useMemo(() => Date.now(), []);
    // shared time domain of both charts so their x axes align exactly
    const domain = useMemo(() => [
        now - days * 86400000,
        now + Math.max(days * 86400000 * 0.02, 2 * 86400000)
    ], [now, days]);
    const tickFormat = (value) => {
        const label = moment(value).format("DD MMM");
        const days = _.round((now - value) / 86400000);
        if (days < 1) return `${label} (today)`;
        return `${label} (${days} day${days === 1 ? "" : "s"} ago)`;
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

    if (!isReady) return <Spinner />;

    return (
        <div ref={chartAreaRef}>
            <div className="flex flex--wrap center-items" style={{ gap: "0.75rem", marginBottom: "0.75rem" }}>
                {stateTags.map((state_tag) => (
                    <StateLegendEntry key={state_tag} state_tag={state_tag} colorOf={colorOf} nameOf={nameOf} />
                ))}
            </div>
            <Card style={{ marginBottom: "0.75rem", padding: "0.5rem" }}>
                <HeartbeatLaneChart
                    rows={laneRows}
                    width={chartWidth}
                    days={days}
                    domain={domain}
                    sizeBySampleCount={sizeBySampleCount}
                    colorOf={colorOf}
                    tickFormat={tickFormat}
                    renderTooltip={(datum) => (
                        <LaneTooltipContent
                            datum={datum}
                            submissionTitleMap={submissionTitleMap}
                            nameOf={nameOf}
                        />
                    )}
                />
            </Card>
            <h4>Submissions in the open states per day</h4>
            <p>History of the number of submissions in each open state at a given day, showing the peaks of work. Done and later states are excluded.</p>
            <Card style={{ padding: "0.5rem" }}>
                <HeartbeatCumulativeChart
                    cumulative={cumulative}
                    width={chartWidth}
                    domain={domain}
                    stateOrder={CUMULATIVE_STATE_ORDER}
                    colorOf={colorOf}
                    tickFormat={tickFormat}
                    renderTooltip={(datum) => <CumulativeTooltipContent datum={datum} nameOf={nameOf} />}
                />
            </Card>
            {areTitlesReady ? null : <div style={{ fontSize: "0.75rem", color: "#999999" }}>Loading submission titles ...</div>}
        </div>
    );
}

SubmissionHeartbeat.propTypes = {
    userRole: PropTypes.number
}

function SubmissionHeartbeat({ userRole = 0 }) {
    const [days, setDays] = useState(180);
    const [showCompleted, setShowCompleted] = useState(false);
    const [sizeBySampleCount, setSizeBySampleCount] = useState(false);

    const isCurator = _.isNumber(userRole) && userRole >= CURATOR_ROLE;
    const { data, isLoading, isError, error } = api.stats.submissionDurations.useGetSubmissionHeartbeat(
        { days }, { enabled: isCurator, staleTime: 0 }
    );

    const now = useMemo(() => Date.now(), [data]);
    const laneRows = useMemo(
        () => _.isArray(data?.submissions) ? getLaneRows(data.submissions, days, showCompleted, now) : [],
        [data, days, showCompleted, now]
    );
    const laneTags = useMemo(() => laneRows.map((row) => row.tag), [laneRows]);
    const cumulative = useMemo(() => {
        const rows = (_.isArray(data?.cumulative) ? data.cumulative : []).map(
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
            <h3>Submission Heartbeat</h3>
            <p>
                Time trajectory of the submissions and the time they stay in each submission state.
                The x axis ends today; hovering a segment shows the date the state was changed
                (referenced to today). The newest submission is at the top.
            </p>

            <div className="flex flex--wrap center-items" style={{ gap: "1rem", marginBottom: "0.75rem" }}>
                <span className="flex center-items" style={{ gap: "0.4rem" }}>
                    Time window
                    <HTMLSelect
                        value={days}
                        onChange={(event) => setDays(_.toNumber(event.target.value))}
                        options={DAY_OPTIONS.map((d) => ({ value: d, label: `${d} days` }))}
                    />
                </span>
                <Switch
                    label="Show completed projects"
                    checked={showCompleted}
                    onChange={(event) => setShowCompleted(event.currentTarget.checked)}
                />
                <Switch
                    label="Circle size = sample count"
                    checked={sizeBySampleCount}
                    onChange={(event) => setSizeBySampleCount(event.currentTarget.checked)}
                />
            </div>

            <Card style={{ marginBottom: "0.75rem", padding: "0.5rem" }}>
                <div className="flex center-items" style={{ gap: "2rem" }}>
                    <div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 600 }}>{_.isFinite(data?.total_submissions) ? data.total_submissions : "—"}</div>
                        <div>total submissions in the database</div>
                    </div>
                    <div>
                        <div style={{ fontSize: "1.4rem", fontWeight: 600 }}>{laneRows.length}</div>
                        <div>shown in the time window</div>
                    </div>
                </div>
            </Card>

            {isLoading ? <Spinner /> : null}
            {isError ? <Callout intent="danger" title="Could not load the heartbeat data">{_.get(error, "message", "")}</Callout> : null}

            {_.isArray(data?.submissions) ? (
                <WithSubmissionTitles
                    Component={SubmissionHeartbeatView}
                    submission_tags={laneTags}
                    {...{
                        laneRows,
                        cumulative,
                        days,
                        showCompleted,
                        sizeBySampleCount
                    }}
                />
            ) : null}
        </div>
    );
}

export default SubmissionHeartbeat;
