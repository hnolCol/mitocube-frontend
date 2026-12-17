import { useEffect, useMemo, useState } from "react"
import PropTypes from "prop-types"
import _ from "lodash"
import { Button, Checkbox, Dialog, DialogBody, DialogFooter } from "@blueprintjs/core"
import { api } from "@/api"
import { titleFormat } from "@/services/format/string"
import { getFormatDateFromTimestamp } from "@/services/date/format"
import { OptionButton } from "@/comps/core/base/buttons/OptionButton"
import { CreatedAt } from "@/comps/core/metrics/CreatedAt"
import { UserFullName } from "@/comps/core/input/api/UserInput"
import { SUBMISSION_STATES } from "@/comps/modularprocedures/Shared"
import "./print.css"

const DEFAULT_PRINT_STATES = [SUBMISSION_STATES.AWAITING_SAMPLES, SUBMISSION_STATES.SUBMITTED]

/**
 * @description One entry of the organize print view: submission tag, title, user name,
 * creation date, sample count and the processing states of the samples.
 * Reports to the parent when all data is resolved (used to trigger window.print()
 * only once the print view is complete).
 * @returns {JSX.Element} The print entry.
 */
function PrintSubmissionEntry({ row, onReady = () => {} }) {
    const { data: title, isSuccess: isTitleSuccess } = api.submissions.title.useGetSubmissionTitle(
        { tag: row.submission_tag }, { enabled: _.isString(row.submission_tag), staleTime: 300000 })
    const { data: created_at, isSuccess: isCreatedAtSuccess } = api.submissions.core.useGetSubmissionCreatedAt(
        { tag: row.submission_tag }, { enabled: _.isString(row.submission_tag), staleTime: 300000 })
    const { data: sampleStates, isSuccess: isSampleStatesSuccess } = api.samples.processingStates.useGetSubmissionSampleProcessingStates(
        { tag: row.submission_tag }, { enabled: _.isString(row.submission_tag), staleTime: 60000 })
    const { data: sampleStateEnum, isSuccess: isSampleStateEnumSuccess } = api.samples.processingStates.useGetSampleProcessingStates()

    const isReady = isTitleSuccess && isCreatedAtSuccess && isSampleStatesSuccess && isSampleStateEnumSuccess

    useEffect(() => {
        if (isReady) onReady()
    }, [isReady])

    const stateDistribution = useMemo(() => {
        if (!isReady) return ""
        const entries = _.isArray(sampleStates) ? sampleStates : []
        const withState = _.countBy(_.compact(_.map(entries, "state_tag")))
        const withoutState = entries.length - _.sum(_.values(withState))
        const parts = _.sortBy(_.keys(withState), _.toNumber).map((tag) => {
            const name = _.findKey(sampleStateEnum, (state) => state.tag === _.toNumber(tag))
            return `${withState[tag]}x ${_.isString(name) ? titleFormat(name) : `state ${tag}`}`
        })
        if (withoutState > 0) parts.unshift(`${withoutState}x no state yet`)
        return parts.length > 0 ? parts.join(", ") : "no samples"
    }, [isReady, sampleStates, sampleStateEnum])

    return (
        <div className="organize-print-entry">
            <div style={{ display: "grid", gridTemplateColumns: "6rem 12rem 1fr", gap: "0.5rem", alignItems: "baseline" }}>
                <span style={{ fontWeight: "bold" }}>{row.submission_tag}</span>
                <UserFullName tag={row.user_tag} />
                <span>{_.isString(title) && title.trim().length > 0 ? title : ""}</span>
            </div>
            <div className="flex center-items" style={{ gap: "0.4rem", color: "#333", fontSize: "0.9rem" }}>
                {_.isNumber(created_at) ? <CreatedAt createdat={created_at} addFromNow={false} /> : null}
                <span>·</span>
                <span>{row.sample_count} sample{row.sample_count === 1 ? "" : "s"}</span>
            </div>
            <div style={{ fontSize: "0.9rem" }}>
                <span style={{ fontWeight: "bold" }}>Sample processing states: </span>
                <span>{stateDistribution}</span>
            </div>
        </div>
    )
}

PrintSubmissionEntry.propTypes = {
    row: PropTypes.object.isRequired,
    onReady: PropTypes.func
}

/**
 * @description The print layout of the selected submissions: a header with the print
 * date followed by one block per submission. Rendered into a print-only container and
 * printed via the browser print dialog.
 * @returns {JSX.Element} The print view.
 */
export function OrganizePrintView({ rows, onDone = () => {} }) {
    const [readyCount, setReadyCount] = useState(0)
    const printDate = useMemo(() => {
        const [m, formatted] = getFormatDateFromTimestamp(Date.now())
        return formatted
    }, [])

    useEffect(() => {
        if (readyCount >= rows.length && rows.length > 0) {
            const timeout = setTimeout(() => {
                window.print()
                onDone()
            }, 100)
            return () => clearTimeout(timeout)
        }
    }, [readyCount, rows.length])

    return (
        <div>
            <h3 style={{ marginBottom: "0.25rem" }}>Organize Submissions ({rows.length})</h3>
            <div style={{ marginBottom: "0.75rem", color: "#333" }}>Printed on {printDate}</div>
            {rows.map((row) => (
                <PrintSubmissionEntry key={row.submission_tag} row={row} onReady={() => setReadyCount((count) => count + 1)} />
            ))}
        </div>
    )
}

OrganizePrintView.propTypes = {
    rows: PropTypes.array.isRequired,
    onDone: PropTypes.func
}

/**
 * @description Dialog to select the submissions to print from the Organize tab. The
 * submission states to include are chosen with option buttons (default: SUBMITTED and
 * AWAITING_SAMPLES), the submissions of those states are listed with checkboxes and
 * the print button prints tag, title, user name, date and the sample processing states
 * of the selected submissions.
 * @returns {JSX.Element} The print dialog.
 */
export function PrintSubmissionsDialog({ isOpen, onClose, onPrint }) {
    const [selectedStates, setSelectedStates] = useState(DEFAULT_PRINT_STATES)
    const [selectedTags, setSelectedTags] = useState(undefined)
    const [isPrinting, setIsPrinting] = useState(false)

    const { data: submissionStates } = api.submissions.states.useGetStates()
    const stateTagsParam = selectedStates.join(";")
    const { data: rowsData, isLoading } = api.stats.submissionDurations.useGetCurrentStateDurations(
        { states: stateTagsParam }, { enabled: isOpen, staleTime: 0 })

    const rows = useMemo(() => (_.isArray(rowsData) ? rowsData : []), [rowsData])
    const rowsByState = useMemo(() => _.groupBy(rows, "state_tag"), [rows])

    useEffect(() => {
        setSelectedTags(undefined)
    }, [stateTagsParam])

    const selectedSet = useMemo(() => {
        if (_.isArray(selectedTags)) return new Set(selectedTags)
        return new Set(rows.map((row) => row.submission_tag))
    }, [selectedTags, rows])

    const toggleState = (state_tag) => {
        setSelectedStates((prev) => {
            const tag = _.toNumber(state_tag)
            return prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
        })
    }

    const toggleTag = (tag) => {
        setSelectedTags((prev) => {
            const current = _.isArray(prev) ? prev : rows.map((row) => row.submission_tag)
            return current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]
        })
    }

    const selectedRows = useMemo(() => rows.filter((row) => selectedSet.has(row.submission_tag)), [rows, selectedSet])

    const allSelected = rows.length > 0 && rows.every((row) => selectedSet.has(row.submission_tag))
    const someSelected = rows.length > 0 && rows.some((row) => selectedSet.has(row.submission_tag))
    const toggleAll = () => {
        setSelectedTags(allSelected ? [] : rows.map((row) => row.submission_tag))
    }

    const handlePrint = () => {
        setIsPrinting(true)
        if (_.isFunction(onPrint)) onPrint(selectedRows)
    }

    const handleDone = () => setIsPrinting(false)

    const stateNameComponents = _.map(submissionStates, (state_tag) => (
        <StateOptionButton key={state_tag} state_tag={state_tag} isSelected={selectedStates.includes(_.toNumber(state_tag))} onToggle={toggleState} />
    ))

    return (
        <Dialog isOpen={isOpen} onClose={onClose} title="Print submissions" style={{ width: "700px" }}>
            <DialogBody>
                <div style={{ marginBottom: "0.75rem" }}>
                    <div style={{ fontWeight: "bold", marginBottom: "0.25rem" }}>Submission states to include:</div>
                    <div className="flex center-items" style={{ flexWrap: "wrap" }}>{stateNameComponents}</div>
                </div>
                <div style={{ marginBottom: "0.25rem" }}>
                    <div style={{ fontWeight: "bold", marginBottom: "0.25rem" }}>
                        Submissions ({selectedRows.length}{selectedRows.length !== rows.length ? ` of ${rows.length}` : ""}):
                    </div>
                    {isLoading ? <div>Loading submissions...</div> : null}
                    {!isLoading && rows.length === 0 ? <div>No submissions in the selected states.</div> : null}
                    {!isLoading && rows.length > 0 ? (
                        <div style={{ height: "40vh", overflowY: "auto", border: "1px solid #e5e5e5", borderRadius: "3px", padding: "0.25rem 0.5rem" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "1.75rem 6rem 11rem 1fr", gap: "0.5rem", alignItems: "center", fontWeight: "bold", fontSize: "0.75rem", color: "#555", position: "sticky", top: 0, backgroundColor: "#ffffff", borderBottom: "1px solid #e5e5e5", padding: "0.15rem 0" }}>
                                <Checkbox checked={allSelected} indeterminate={!allSelected && someSelected} onChange={toggleAll} title="Select all" />
                                <span>Submission</span>
                                <span>User</span>
                                <span>Title</span>
                            </div>
                            {rows.map((row) => (
                                <div key={row.submission_tag} style={{ display: "grid", gridTemplateColumns: "1.75rem 6rem 11rem 1fr", gap: "0.5rem", alignItems: "center", padding: "0.1rem 0" }}>
                                    <Checkbox checked={selectedSet.has(row.submission_tag)} onChange={() => toggleTag(row.submission_tag)} />
                                    <span style={{ fontWeight: "bold" }}>{row.submission_tag}</span>
                                    <UserFullName tag={row.user_tag} />
                                    <SubmissionTitle tag={row.submission_tag} />
                                </div>
                            ))}
                        </div>
                    ) : null}
                </div>
            </DialogBody>
            <DialogFooter actions={
                <>
                    <Button text="Cancel" onClick={onClose} />
                    <Button intent="primary" text={`Print ${selectedRows.length}`}
                        disabled={selectedRows.length === 0 || isPrinting} loading={isPrinting} onClick={handlePrint} />
                </>
            } />
        </Dialog>
    )
}

PrintSubmissionsDialog.propTypes = {
    isOpen: PropTypes.bool,
    onClose: PropTypes.func.isRequired,
    onPrint: PropTypes.func
}

function StateOptionButton({ state_tag, isSelected, onToggle }) {
    const { data: stateName } = api.states.useGetStateName({ tag: state_tag }, { enabled: _.isFinite(_.toNumber(state_tag)) })
    return <OptionButton isSelected={isSelected} onClick={() => onToggle(state_tag)}>
        <span>{_.isString(stateName) ? titleFormat(stateName) : `State ${state_tag}`}</span>
    </OptionButton>
}

StateOptionButton.propTypes = {
    state_tag: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    isSelected: PropTypes.bool,
    onToggle: PropTypes.func
}

function SubmissionTitle({ tag }) {
    const { data: title } = api.submissions.title.useGetSubmissionTitle(
        { tag }, { enabled: _.isString(tag), staleTime: 300000 })
    return <span>{_.isString(title) && title.trim().length > 0 ? title : ""}</span>
}
