import _ from "lodash"
import { api } from "@/api"
import { usePrefetchSampleStateTexts } from "@/api/orchestrated/states"
import { titleFormat } from "@/services/format/string"

/**
 * @description Summary of the current processing states of the samples of a
 * submission: one colored chip per state with the number of samples currently
 * in that state.
 * @param {Object} props
 * @param {String} props.submission_tag - The tag of the submission.
 * @returns {JSX.Element} The processing state summary.
 */
export function SubmissionProcessingStateSummary({ submission_tag }) {

    const { data: counts } = api.samples.processingStates.useGetSubmissionProcessingStateCounts(
        { tag: submission_tag }, { enabled: _.isString(submission_tag), staleTime: 60000 }
    )

    const stateRows = _.toPairs(counts || {})
        .map(([state_tag, count]) => ({ state_tag: _.toNumber(state_tag), count }))
        .filter((row) => _.isFinite(row.state_tag) && _.isNumber(row.count) && row.count > 0)
        .sort((a, b) => a.state_tag - b.state_tag)

    const { isReady, nameOf, colorOf } = usePrefetchSampleStateTexts(_.map(stateRows, "state_tag"))

    if (!_.isString(submission_tag) || stateRows.length === 0 || !isReady) return null

    return <div className="flex flex--wrap center-items" style={{ gap: "0.5rem", marginBottom: "0.5rem", width: "85%" }}>
        <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Current processing states:</span>
        {stateRows.map((row) =>
            <span key={row.state_tag} className="flex center-items div--round"
                style={{ gap: "0.35rem", padding: "0.15rem 0.6rem", background: "#f0f0f0", fontSize: "0.85rem" }}>
                <span style={{ width: "0.6rem", height: "0.6rem", borderRadius: "50%", background: colorOf(row.state_tag), display: "inline-block" }} />
                {titleFormat(nameOf(row.state_tag) || `State ${row.state_tag}`)}: {row.count}
            </span>
        )}
    </div>
}
