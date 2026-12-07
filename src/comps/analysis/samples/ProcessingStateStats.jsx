import _ from "lodash"
import { api } from "@/api"
import { usePrefetchSampleStateTexts } from "@/api/orchestrated/states"
import { titleFormat } from "@/services/format/string"

/**
 * Median of a list of numbers (the middle value, or the mean of the two middle
 * values for an even number of entries).
 */
const medianOf = (values) => {
    const sorted = _.sortBy(values)
    const middle = Math.floor(sorted.length / 2)
    return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * Bar row of a horizontal bar chart: a colored bar scaled to the maximum value
 * and the value (and optional range) as text.
 */
function StatsBarRow({ label, value, maxValue, color, valueLabel }) {
    const width = _.isFinite(maxValue) && maxValue > 0 ? Math.max((value / maxValue) * 100, 2) : 0
    return <div className="flex center-items" style={{ gap: "0.5rem", marginBottom: "0.25rem" }}>
        <span style={{ minWidth: "9rem", fontSize: "0.85rem" }}>{label}</span>
        <div style={{ flex: 1, background: "#f0f0f0", borderRadius: "0.25rem", height: "1rem", position: "relative" }}>
            <div style={{ width: `${width}%`, background: color, borderRadius: "0.25rem", height: "1rem", minWidth: "2px" }} />
        </div>
        <span style={{ minWidth: "5rem", fontSize: "0.8rem", color: "#666666" }}>{valueLabel}</span>
    </div>
}

/**
 * @description Processing statistics of the samples of a submission, based on the
 * processing state transitions:
 * a) in which state the samples arrived at the facility (their first recorded
 *    processing state) and
 * b) how long the samples remained in each state (dwell time, median with range).
 * @param {Object} props
 * @param {String} props.submission_tag - The tag of the submission.
 * @returns {JSX.Element} The processing statistics.
 */
export function SubmissionProcessingStateStats({ submission_tag }) {

    const { data: transitions, isLoading, isError } = api.samples.processingStates.useGetSubmissionProcessingStateTransitions(
        { tag: submission_tag }, { enabled: _.isString(submission_tag), staleTime: 60000 }
    )

    const transitionsList = _.isArray(transitions) ? transitions : []
    const state_tags = _.uniq(_.compact(_.flatMap(transitionsList, (entry) => [entry.from_state_tag, entry.to_state_tag])))
    const { isReady, nameOf, colorOf } = usePrefetchSampleStateTexts(state_tags)

    // a) arrival states: the first transition of a sample has from_state_tag = null
    const arrivalCounts = _.countBy(
        transitionsList.filter((entry) => _.isNull(entry.from_state_tag)),
        (entry) => entry.to_state_tag
    )
    const arrivalRows = _.map(arrivalCounts, (count, state_tag) => ({
        state_tag: _.toNumber(state_tag), count
    })).sort((a, b) => a.state_tag - b.state_tag)
    const maxArrivalCount = _.max(_.map(arrivalRows, "count")) || 0

    // b) dwell times: for every state the samples remained in, group the durations
    const dwellRows = _
        .chain(transitionsList)
        .filter((entry) => _.isNumber(entry.from_state_tag) && _.isNumber(entry.duration_days))
        .groupBy((entry) => entry.from_state_tag)
        .map((entries, state_tag) => {
            const durations = _.map(entries, "duration_days")
            return {
                state_tag: _.toNumber(state_tag),
                median: _.round(medianOf(durations), 1),
                min: _.round(_.min(durations), 1),
                max: _.round(_.max(durations), 1),
                samples: durations.length
            }
        })
        .sortBy("state_tag")
        .value()
    const maxMedianDwell = _.max(_.map(dwellRows, "median")) || 0

    if (!_.isString(submission_tag)) return null
    if (isLoading) return null
    if (isError) return null
    if (transitionsList.length === 0) return null

    return <div className="bg--lightgrey padding--medium div--round margin-top--little" style={{ width: "80%" }}>
        <h4>Sample processing statistics</h4>
        {!isReady ? null : <>
            <div className="flex flex--wrap" style={{ gap: "2rem" }}>
                <div style={{ flex: 1, minWidth: "300px" }}>
                    <p style={{ fontWeight: 600, marginBottom: "0.5rem" }}>Arrival state of the samples</p>
                    <p className="font-size--small" style={{ color: "#666666" }}>
                        In which processing state the samples arrived at the facility (their first recorded state).
                    </p>
                    {arrivalRows.length > 0 ? arrivalRows.map((row) =>
                        <StatsBarRow key={row.state_tag}
                            label={titleFormat(nameOf(row.state_tag) || `State ${row.state_tag}`)}
                            value={row.count}
                            maxValue={maxArrivalCount}
                            color={colorOf(row.state_tag)}
                            valueLabel={`${row.count} sample${row.count === 1 ? "" : "s"}`} />
                    ) : <p className="font-size--small">No processing states recorded yet.</p>}
                </div>
                <div style={{ flex: 1, minWidth: "300px" }}>
                    <p style={{ fontWeight: 600, marginBottom: "0.5rem" }}>Time spent in each state</p>
                    <p className="font-size--small" style={{ color: "#666666" }}>
                        Median number of days the samples remained in each state (min - max across the samples).
                        The current state of a sample is not counted until it is left.
                    </p>
                    {dwellRows.length > 0 ? dwellRows.map((row) =>
                        <StatsBarRow key={row.state_tag}
                            label={titleFormat(nameOf(row.state_tag) || `State ${row.state_tag}`)}
                            value={row.median}
                            maxValue={maxMedianDwell}
                            color={colorOf(row.state_tag)}
                            valueLabel={`${row.median} d (${row.min} - ${row.max}, n=${row.samples})`} />
                    ) : <p className="font-size--small">No completed processing steps yet.</p>}
                </div>
            </div>
        </>}
    </div>
}
