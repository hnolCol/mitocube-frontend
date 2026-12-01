import { useMemo, useState } from "react";
import PropTypes from "prop-types";
import _ from "lodash";
import { Card, HTMLSelect, Spinner, Switch, Callout } from "@blueprintjs/core";
import { api } from "@/api";
import { useViewport } from "@/hooks/useViewport";
import { RestrictedAreaCallout } from "../../core/base/callouts/RestrictedAreaCallout";
import { LaneChart, getStateChangeDateLabel } from "./LaneChart";
import { CumulativeChart, STATE_ORDER } from "./CumulativeChart";

const CURATOR_ROLE = 3; // must match UserRolesEnum.CURATOR in the backend
const DONE_STATE = 4; // states >= 4 (done, active, published) count as done
const DAY_OPTIONS = [30, 90, 180, 365];

/**
 * @description Legend entry for one submission state: a circle in the state color and
 * the state name (the names and colors are fetched from the API like everywhere else).
 */
function StateLegendEntry({ state_tag }) {
    const { data: stateName } = api.states.useGetStateName({ tag: state_tag });
    const { data: stateColor } = api.states.useGetStateColor({ tag: state_tag });
    return (
        <span className="flex center-items" style={{ gap: "0.3rem" }}>
            <span
                style={{
                    width: "10px", height: "10px", borderRadius: "50%",
                    backgroundColor: _.isString(stateColor) ? stateColor : "#cfcfcf",
                    display: "inline-block"
                }}
            />
            {_.isString(stateName) ? _.capitalize(stateName) : `State ${state_tag}`}
        </span>
    );
}

StateLegendEntry.propTypes = { state_tag: PropTypes.number.isRequired };

/**
 * @description Prepares the lane plot rows: one row per visible submission, with the
 * state segments clipped to the selected time window (ending today) and the markers
 * at the state-change dates. The newest submission is the first row (top).
 */
function getLaneRows(submissions, days, showCompleted, now) {
    const windowStart = now - days * 86400000;
    const rows = [];
    for (const submission of submissions) {
        const history = _.isArray(submission.history) ? submission.history : [];
        if (history.length === 0) continue;
        const completedAt = _.get(history.find((event) => event.state_tag >= DONE_STATE), "since", null);
        const completedInWindow = _.isNumber(completedAt) && completedAt >= windowStart;
        if (_.isNumber(completedAt) && completedAt < windowStart) continue; // finished before the window
        if (!showCompleted && completedAt !== null) continue; // completed submissions are toggled

        const segments = [];
        const markers = [];
        history.forEach((event, idx) => {
            const end = idx + 1 < history.length ? history[idx + 1].since : now;
            if (event.since > now || end <= event.since) return;
            const isDone = event.state_tag >= DONE_STATE;
            const clampedStart = Math.max(event.since, windowStart);
            if (clampedStart <= now) {
                segments.push({
                    state_tag: event.state_tag,
                    start: event.since,
                    end,
                    faded: isDone
                });
                if (event.since >= windowStart) {
                    markers.push({ state_tag: event.state_tag, since: event.since, faded: isDone });
                }
            }
        });
        if (segments.length === 0) continue;
        rows.push({
            tag: submission.submission_tag,
            created_at: submission.created_at,
            sample_count: submission.sample_count,
            segments: segments.map((segment) => ({
                ...segment,
                dateLabel: getStateChangeDateLabel(segment.start, now)
            })),
            markers: markers.map((marker) => ({
                ...marker,
                dateLabel: getStateChangeDateLabel(marker.since, now)
            }))
        });
    }
    return rows;
}

SubmissionHeartbeat.propTypes = {
    userRole: PropTypes.number
}

function SubmissionHeartbeat({ userRole = 0 }) {
    const [days, setDays] = useState(180);
    const [showCompleted, setShowCompleted] = useState(false);
    const [sizeBySampleCount, setSizeBySampleCount] = useState(false);
    const { width: viewportWidth } = useViewport();

    const isCurator = _.isNumber(userRole) && userRole >= CURATOR_ROLE;
    const { data, isLoading, isError, error } = api.stats.submissionDurations.useGetSubmissionHeartbeat(
        { days }, { enabled: isCurator, staleTime: 0 }
    );

    const now = useMemo(() => Date.now(), [data]);
    const laneRows = useMemo(
        () => _.isArray(data?.submissions) ? getLaneRows(data.submissions, days, showCompleted, now) : [],
        [data, days, showCompleted, now]
    );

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
                <span className="flex center-items" style={{ gap: "0.75rem", marginLeft: "auto" }}>
                    {STATE_ORDER.map((state_tag) => <StateLegendEntry key={state_tag} state_tag={state_tag} />)}
                </span>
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
                <>
                    <Card style={{ marginBottom: "0.75rem", padding: "0.5rem" }}>
                        <LaneChart
                            rows={laneRows}
                            width={Math.min(Math.max(viewportWidth - 80, 400), 1400)}
                            days={days}
                            sizeBySampleCount={sizeBySampleCount}
                        />
                    </Card>
                    <h4>Submissions per state per day</h4>
                    <p>Cumulative history of the number of submissions in each state (up to done) at a given day.</p>
                    <Card style={{ padding: "0.5rem" }}>
                        <CumulativeChart
                            cumulative={_.isArray(data.cumulative) ? data.cumulative : []}
                            width={Math.min(Math.max(viewportWidth - 80, 400), 1400)}
                        />
                    </Card>
                </>
            ) : null}
        </div>
    );
}

export default SubmissionHeartbeat;
