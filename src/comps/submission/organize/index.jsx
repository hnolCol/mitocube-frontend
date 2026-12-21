import { useCallback, useEffect, useMemo, useState } from "react"
import PropTypes from "prop-types"
import _ from "lodash"
import { motion } from "framer-motion"
import { useNavigate } from "react-router"
import { Dialog, DialogBody } from "@blueprintjs/core"
import { useQueryClient } from "@tanstack/react-query"

import { api } from "@/api"
import { titleFormat } from "@/services/format/string"
import APIError from "@/comps/core/error/APIerror"
import { OptionButton } from "@/comps/core/base/buttons/OptionButton"
import { CreatedAt } from "@/comps/core/metrics/CreatedAt"
import { StateHeader } from "../view/StateHeader"
import { UserFullName } from "@/comps/core/input/api/UserInput"
import { TinyXButton, SUBMISSION_STATES } from "@/comps/modularprocedures/Shared"
import { OrganizePrintView, PrintSubmissionsDialog } from "./PrintSubmissions"

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend; below that (incl. group curators/PIs) only the restricted-area callout is shown
const DEFAULT_VISIBLE_PER_STATE = 8
const AWAITING_SAMPLES_STATE_TAG = -10 // must match SubmissionStatesEnums.AWAITING_SAMPLES in the backend
const DONE_STATE_TAG = 40 // must match SubmissionStatesEnums.DONE in the backend
const OPEN_STATE_TAGS = [AWAITING_SAMPLES_STATE_TAG, 0, 10, 20, 30] // submitted, processed, measuring, analysis
const RECENT_DONE_DAYS = 14 // submissions moved to DONE within this many days count as "recently done"


StateTimelineSegment.propTypes = {
    state_tag: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    days: PropTypes.number.isRequired,
    width: PropTypes.number.isRequired,
    height: PropTypes.number.isRequired
}


/**
 * @description One rectangle of the state timeline, colored by the state color with the
 * state name and duration as tooltip.
 * @returns {JSX.Element}
 */
function StateTimelineSegment({ state_tag, days, width, height }) {
    const { data: stateColor } = api.states.useGetStateColor({ tag: state_tag })
    const { data: stateName } = api.states.useGetStateName({ tag: state_tag })
    return (
        <rect
            width={width}
            height={height}
            fill={_.isString(stateColor) ? stateColor : "#cfcfcf"}
        >
            <title>{`${_.isString(stateName) ? stateName.replace(/_/g, " ") : state_tag}: ${_.round(days, 1)} days`}</title>
        </rect>
    )
}


StateTimelineBar.propTypes = {
    history: PropTypes.array,
    maxTotalDays: PropTypes.number,
    width: PropTypes.number,
    height: PropTypes.number
}


/**
 * @description The total lifespan of a submission in days based on its state history
 * (from the first state until now).
 * @returns {Number}
 */
function getTotalDays(history) {
    if (!_.isArray(history) || history.length === 0) return 0
    return Math.max((Date.now() - history[0].state_since) / 86400000, 0)
}


/**
 * @description Humanizes a duration in days into a short phrase like "3 weeks" or "2 days".
 * @returns {String}
 */
function formatDurationPhrase(days) {
    if (!_.isFinite(days) || days < 0) return null
    if (days < 1) return "today"
    if (days < 7) return `${_.round(days)} day${days < 2 ? "" : "s"}`
    if (days < 30) return `${_.round(days / 7)} week${days < 14 ? "" : "s"}`
    if (days < 365) return `${_.round(days / 30)} month${days < 60 ? "" : "s"}`
    return `${_.round(days / 365)} year${days < 730 ? "" : "s"}`
}


/**
 * @description A minimalistic timeline of the states a submission was in and for how long:
 * rectangles aligned next to each other, each colored by the state color. All timelines on
 * the board share the same time scale (maxTotalDays maps to the full width), so the strips
 * are comparable across submissions; the current state extends to now.
 * @returns {JSX.Element|null}
 */
export function StateTimelineBar({ history, maxTotalDays, width = 170, height = 10 }) {
    if (!_.isArray(history) || history.length === 0) return null
    const now = Date.now()
    const segments = history.map((entry, idx) => {
        const end = idx + 1 < history.length ? history[idx + 1].state_since : now
        return { state_tag: entry.state_tag, days: Math.max((end - entry.state_since) / 86400000, 0) }
    })
    const totalDays = _.sumBy(segments, "days")
    if (!_.isFinite(totalDays) || totalDays <= 0) return null
    const scale = _.isFinite(maxTotalDays) && maxTotalDays > 0 ? totalDays / maxTotalDays : 1
    const stripWidth = Math.min(scale, 1) * width
    let offset = 0
    return (
        <svg width={width} height={height} style={{ display: "block", borderRadius: 2, flexShrink: 0 }}>
            <rect width={width} height={height} fill="#f0f0f0" />
            {segments.map((segment, idx) => {
                const segmentWidth = (segment.days / totalDays) * stripWidth
                const x = offset
                offset += segmentWidth
                return (
                    <g key={`${segment.state_tag}-${idx}`} transform={`translate(${x}, 0)`}>
                        <StateTimelineSegment state_tag={segment.state_tag} days={segment.days} width={Math.max(segmentWidth, 0.5)} height={height} />
                    </g>
                )
            })}
        </svg>
    )
}


ProcedureChip.propTypes = {
    link: PropTypes.shape({
        procedure_tag: PropTypes.string,
        done: PropTypes.bool
    }).isRequired,
    canEdit: PropTypes.bool,
    onUnlink: PropTypes.func
}


/**
 * @description Chip showing an assigned modular procedure of a submission. Done procedures
 * show a checkmark; editable chips can be unlinked via the remove button.
 * @returns {JSX.Element}
 */
export function ProcedureChip({ link, canEdit = false, onUnlink }) {
    const { data: procedure } = api.modularProcedures.query.useGetModularProcedureByTag(
        { tag: link.procedure_tag }, { enabled: _.isString(link.procedure_tag), staleTime: 300000 })
    return (
        <span className="submission-metric-view" style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem",
            minWidth: 0, maxWidth: "100%", overflow: "hidden", minHeight: 0, margin: "0.1rem 0.25rem" }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {link.done ? "✔" : "▸"} {procedure?.title || link.procedure_tag}
            </span>
            {canEdit && !link.done ? (
                <TinyXButton title="Unassign this submission from the module" onClick={onUnlink} />
            ) : null}
        </span>
    )
}


AssignProcedureDialog.propTypes = {
    submission_tag: PropTypes.string,
    assignedProcedureTags: PropTypes.array,
    onClose: PropTypes.func.isRequired
}


/**
 * @description Dialog to assign a published modular procedure to a submission.
 * @returns {JSX.Element}
 */
export function AssignProcedureDialog({ submission_tag, assignedProcedureTags = [], onClose, onAssigned }) {
    const queryClient = useQueryClient()
    const [selectedTag, setSelectedTag] = useState(null)
    const [blockedTags, setBlockedTags] = useState([])
    const { data: procedure_tags } = api.modularProcedures.query.useGetModularProceduresByQuery(
        { status: "PUBLISHED", latest_only: true }, { staleTime: 300000 })
    const { mutate: linkProcedure, isPending, isError, error } = api.modularProcedures.modify.useLinkModularProcedureToSubmission()
    const options = (_.isArray(procedure_tags) ? procedure_tags : []).filter(tag => !assignedProcedureTags.includes(tag))
    // the current processing states of the submission's samples: modules that require a sample
    // processing state the samples do not have stay visible but are disabled
    const { data: submissionSampleStates } = api.samples.processingStates.useGetSubmissionSampleProcessingStates(
        { tag: submission_tag }, { enabled: _.isString(submission_tag), staleTime: 60000 })
    const { data: sampleStateEnum } = api.samples.processingStates.useGetSampleProcessingStates()
    const handleBlockedChange = useCallback((procedure_tag, blocked) => {
        setBlockedTags((prev) => {
            const next = new Set(prev)
            if (blocked) { next.add(procedure_tag) } else { next.delete(procedure_tag) }
            return next.size === prev.length ? prev : [...next]
        })
    }, [])
    const blockedSelected = blockedTags.includes(selectedTag)
    return (
        <Dialog title="Assign modular procedure" isOpen={_.isString(submission_tag)} onClose={onClose}>
            <DialogBody>
                {isError ? <APIError error={error} /> : null}
                <select
                    className="search-input"
                    value={selectedTag || ""}
                    disabled={isPending || options.length === 0}
                    onChange={(e) => setSelectedTag(e.target.value || null)}
                >
                    <option value="">{options.length === 0 ? "No published procedures available" : "Select procedure…"}</option>
                    {options.map(tag => <ProcedureOption key={tag} procedure_tag={tag}
                        sample_states={submissionSampleStates} states_enum={sampleStateEnum}
                        onBlockedChange={handleBlockedChange} />)}
                </select>
                {_.isString(submission_tag) ?
                    <div className="font-size--smallest" style={{ color: "#888", marginTop: "0.25rem" }}>
                        Modules that require a sample processing state the samples of this submission do not have
                        are disabled but shown — the sample states are set on the samples tab.
                    </div> : null}
                <div className="flex center-items gap--default margin-top--little">
                    <button
                        className="basic-button"
                        disabled={!_.isString(selectedTag) || blockedSelected || isPending}
                        onClick={() => linkProcedure({ tag: selectedTag, submission_tag }, {
                            onSuccess: () => {
                                queryClient.invalidateQueries({ queryKey: ["getCurrentStateDurations"] })
                                if (_.isFunction(onAssigned)) onAssigned(selectedTag)
                                onClose()
                            }
                        })}
                    >Assign</button>
                    <button className="basic-button" onClick={onClose} disabled={isPending}>Cancel</button>
                </div>
            </DialogBody>
        </Dialog>
    )
}


ProcedureOption.propTypes = {
    procedure_tag: PropTypes.string.isRequired
}


/**
 * @description Select option resolving a modular procedure tag to its title and version.
 * @returns {JSX.Element}
 */
function ProcedureOption({ procedure_tag, sample_states, states_enum, onBlockedChange }) {
    const { data: procedure } = api.modularProcedures.query.useGetModularProcedureByTag(
        { tag: procedure_tag }, { enabled: _.isString(procedure_tag), staleTime: 300000 })
    // a module with a required sample state is blocked while not every sample of the
    // submission is currently in that state (including samples without any state)
    const requiredState = procedure?.required_sample_state
    const requiredTag = _.isString(requiredState) ? _.get(states_enum, [requiredState, "tag"]) : undefined
    const blocked = _.isString(requiredState) && (_.isArray(sample_states) === false || sample_states.length === 0 ||
        !_.isNumber(requiredTag) || !sample_states.every((entry) => entry.state_tag === requiredTag))
    useEffect(() => {
        if (_.isFunction(onBlockedChange)) onBlockedChange(procedure_tag, blocked)
    }, [procedure_tag, blocked, onBlockedChange])
    return <option value={procedure_tag} disabled={blocked}>
        {procedure?.title || procedure_tag}{_.isFinite(_.toNumber(procedure?.version)) ? ` (v${procedure.version})` : ""}
        {blocked && _.isString(requiredState) ? ` — sample processing state ${requiredState} required` : ""}
    </option>
}


PlusIconButton.propTypes = {
    onClick: PropTypes.func.isRequired,
    title: PropTypes.string
}


/**
 * @description A minimal SVG "+" button used to assign a modular procedure to a submission.
 * @returns {JSX.Element}
 */
/**
 * @description A minimal link icon button that opens the submission page explicitly.
 * @returns {JSX.Element}
 */
function LinkIconButton({ onClick, title = "Open the submission page" }) {
    return (
        <motion.button
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            onClick={onClick}
            title={title}
            aria-label={title}
            style={{ border: "none", background: "transparent", cursor: "pointer", padding: "0.1rem", lineHeight: 0 }}
        >
            <svg width={14} height={14} viewBox="0 0 14 14" fill="none">
                <path d="M5 2.5H4A1.5 1.5 0 0 0 2.5 4v6A1.5 1.5 0 0 0 4 11.5h6A1.5 1.5 0 0 0 11.5 10V9"
                    stroke="#666" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M8 2.5h3.5V6" stroke="#666" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M11.5 2.5L6 8" stroke="#666" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
        </motion.button>
    )
}


function PlusIconButton({ onClick, title = "Assign modular procedure" }) {
    return (
        <motion.button
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            onClick={onClick}
            title={title}
            aria-label={title}
            style={{ border: "none", background: "transparent", cursor: "pointer", padding: "0.1rem", lineHeight: 0 }}
        >
            <svg width={14} height={14} viewBox="0 0 14 14">
                <line x1={7} y1={2.5} x2={7} y2={11.5} stroke="#666" strokeWidth={1.5} strokeLinecap="round" />
                <line x1={2.5} y1={7} x2={11.5} y2={7} stroke="#666" strokeWidth={1.5} strokeLinecap="round" />
            </svg>
        </motion.button>
    )
}


OrganizeSubmissionCard.propTypes = {
    row: PropTypes.object.isRequired,
    maxTotalDays: PropTypes.number,
    isCurator: PropTypes.bool,
    showSampleStateInfo: PropTypes.bool
}


/**
 * @description A single submission card in a state column, drawn as one cohesive component:
 * the creation date, user name and sample count on the first line, the title with the
 * assigned modular procedure chips on the second, and the state timeline with the current
 * state duration and the "+" assign button on the last. Clicking the card opens the submission.
 * @returns {JSX.Element}
 */
export function OrganizeSubmissionCard({ row, maxTotalDays, isCurator = false, showSampleStateInfo = false }) {
    const queryClient = useQueryClient()
    const redirect = useNavigate()
    const [isAssignDialogOpen, setAssignDialogOpen] = useState(false)
    const { mutate: unlinkProcedure } = api.modularProcedures.modify.useUnlinkModularProcedureFromSubmission()
    // in the sample-state grouped SUBMITTED column, mixed submissions get an info sign whose
    // tooltip lists how many of the samples are in which processing state
    const { data: sampleStates } = api.samples.processingStates.useGetSubmissionSampleProcessingStates(
        { tag: row.submission_tag }, { enabled: showSampleStateInfo === true && _.isString(row.submission_tag), staleTime: 60000 })
    const { data: sampleStateEnum } = api.samples.processingStates.useGetSampleProcessingStates(
        {}, { enabled: showSampleStateInfo === true })
    const sampleStateDistribution = useMemo(() => {
        const entries = _.isArray(sampleStates) ? sampleStates : []
        const withState = _.countBy(_.compact(_.map(entries, "state_tag")))
        const withoutState = entries.length - _.sum(_.values(withState))
        const parts = _.sortBy(_.keys(withState), _.toNumber).map((tag) => {
            const name = _.findKey(sampleStateEnum, (state) => state.tag === _.toNumber(tag))
            return { tag: _.toNumber(tag), n: withState[tag], label: _.isString(name) ? titleFormat(name) : `State ${tag}` }
        })
        if (withoutState > 0) parts.unshift({ tag: null, n: withoutState, label: "no state yet" })
        return parts
    }, [sampleStates, sampleStateEnum])
    const isSampleStateMixed = sampleStateDistribution.length > 1
    const sampleStateDistributionText = sampleStateDistribution.map((part) => `${part.n}× ${part.label}`).join(", ")
    // assigning a module on the Organize tab continues directly in the execution setup page:
    // the page creates a new draft execution of the module (backend-generated ID, stable URL)
    // where the plates, sample placement, transfer map and values are designed
    const executionDialogProps = null
    const handleAssigned = (procedure_tag) => {
        redirect(`/modular-procedures/setup?procedure=${procedure_tag}`)
    }
    const { data: title } = api.submissions.title.useGetSubmissionTitle(
        { tag: row.submission_tag }, { enabled: _.isString(row.submission_tag), staleTime: 300000 })
    const { data: created_at } = api.submissions.core.useGetSubmissionCreatedAt(
        { tag: row.submission_tag }, { enabled: _.isString(row.submission_tag), staleTime: 300000 })
    const procedures = _.isArray(row.procedures) ? _.orderBy(row.procedures, ["position"], ["asc"]) : []
    return (
        <div className="submission__item__container">
            <div className="flex center-items gap--little" style={{ color: "#555", fontSize: "0.85rem" }}>
                {_.isNumber(created_at) ? <CreatedAt createdat={created_at} addFromNow={false} /> : null}
                <span>·</span>
                <UserFullName tag={row.user_tag} />
                <span>·</span>
                <span>{row.sample_count} sample{row.sample_count === 1 ? "" : "s"}</span>
                {showSampleStateInfo && isSampleStateMixed ? (
                    <span className="font-size--smallest" style={{ color: "#c87619", cursor: "help" }}
                        title={`Processing states of the samples: ${sampleStateDistributionText} — the submission is grouped by its least advanced sample`}>
                        ⓘ mixed
                    </span>
                ) : null}
            </div>
            <div className="flex center-items gap--little" style={{ flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {_.isString(title) && title.trim().length > 0 ? title : row.submission_tag}
                </span>
                {procedures.map((link) => (
                    <ProcedureChip
                        key={link.procedure_tag}
                        link={link}
                        canEdit={isCurator}
                        onUnlink={() => unlinkProcedure({ tag: link.procedure_tag, submission_tag: row.submission_tag }, {
                            onSuccess: () => queryClient.invalidateQueries({ queryKey: ["getCurrentStateDurations"] })
                        })}
                    />
                ))}
            </div>
            <div className="flex center-items gap--little" style={{ flexWrap: "wrap" }}>
                <StateTimelineBar history={row.history} maxTotalDays={maxTotalDays} />
                {_.isString(formatDurationPhrase(row.duration_days)) ? (
                    <span style={{ fontSize: "0.7rem", color: "#777", whiteSpace: "nowrap" }}>
                        Since {formatDurationPhrase(row.duration_days)}
                    </span>
                ) : null}
                <div style={{ marginLeft: "auto", display: "inline-flex", gap: "0.25rem" }}>
                    {isCurator ? (
                        <PlusIconButton onClick={() => setAssignDialogOpen(true)} />
                    ) : null}
                    <LinkIconButton title="Open the submission page"
                        onClick={() => redirect(`/submissions/${row.submission_tag}`)} />
                </div>
            </div>
            {isAssignDialogOpen ? (
                <AssignProcedureDialog
                    submission_tag={row.submission_tag}
                    assignedProcedureTags={procedures.map(link => link.procedure_tag)}
                    onClose={() => setAssignDialogOpen(false)}
                    onAssigned={handleAssigned}
                />
            ) : null}
        </div>
    )
}


OrganizeStateColumn.propTypes = {
    state_tag: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    rows: PropTypes.array.isRequired,
    maxTotalDays: PropTypes.number,
    isCurator: PropTypes.bool,
    groupBySampleState: PropTypes.bool
}


/**
 * @description Invisible probe that resolves the sample processing state group of a submission
 * (the least advanced of its samples, or null when none of the samples has a state yet) and
 * reports it to the grouped SUBMITTED column of the Organize tab.
 * @returns {null} Renders nothing.
 */
function SampleStateGroupProbe({ submission_tag, onReport }) {
    const { data: sampleStates } = api.samples.processingStates.useGetSubmissionSampleProcessingStates(
        { tag: submission_tag }, { enabled: _.isString(submission_tag), staleTime: 60000 })
    useEffect(() => {
        const entries = _.isArray(sampleStates) ? sampleStates : []
        const stateTags = _.compact(_.map(entries, "state_tag"))
        if (_.isFunction(onReport)) onReport(submission_tag, stateTags.length > 0 ? _.min(stateTags) : null)
    }, [submission_tag, sampleStates, onReport])
    return null
}


/**
 * @description One state column of the organize board: the state header spanning the full
 * column width with the number of submissions, samples and distinct users in that state
 * below it, followed by the submissions currently in that
 * state (longest waiting first). Only the top submissions are shown by default; the
 * remaining ones can be expanded.
 * @returns {JSX.Element}
 */
export function OrganizeStateColumn({ state_tag, rows, maxTotalDays, isCurator = false, groupBySampleState = false }) {
    const [showAll, setShowAll] = useState(false)
    const [sampleStateGroups, setSampleStateGroups] = useState({})
    const sortedRows = _.orderBy(rows, ["duration_days"], ["desc"])
    const visibleRows = showAll ? sortedRows : sortedRows.slice(0, DEFAULT_VISIBLE_PER_STATE)
    const hiddenCount = sortedRows.length - visibleRows.length
    const sampleCount = _.sumBy(sortedRows, "sample_count")
    const userCount = _.uniq(_.map(sortedRows, "user_tag")).length
    const { data: sampleStateEnum } = api.samples.processingStates.useGetSampleProcessingStates(
        {}, { enabled: groupBySampleState })
    const reportSampleStateGroup = useCallback((submission_tag, group) => {
        setSampleStateGroups((prev) => _.isEqual(prev[submission_tag], group) ? prev : { ...prev, [submission_tag]: group })
    }, [])
    // the submissions are grouped by the least advanced sample of the submission (its
    // bottleneck): a project whose samples are partially digested sits in the LYSED group
    const sampleStateGroupsOrdered = useMemo(() => {
        if (!groupBySampleState) return []
        const keys = new Set()
        sortedRows.forEach((row) => {
            if (_.has(sampleStateGroups, row.submission_tag)) keys.add(sampleStateGroups[row.submission_tag])
        })
        return [null, ..._.sortBy([...keys].filter(_.isFinite))] // no state yet first, then ascending
    }, [groupBySampleState, sortedRows, sampleStateGroups])
    const sampleStateGroupRows = (group) =>
        sortedRows.filter((row) => _.has(sampleStateGroups, row.submission_tag) && sampleStateGroups[row.submission_tag] === group)
    const sampleStateGroupName = (group) => group === null ?
        "No processing state yet" :
        titleFormat(_.findKey(sampleStateEnum, (state) => state.tag === group) || `State ${group}`)
    const sampleStateGroupColor = (group) => group === null ?
        "#cfcfcf" :
        _.get(_.find(sampleStateEnum, (state) => state.tag === group), "color", "#9e9e9e")
    return (
        <div className="submission__state_container" style={{ minWidth: "24rem", maxWidth: "26rem", height: "50vh", display: "flex", flexDirection: "column", flex: "0 0 auto" }}>
            <div className="submission__header__container" style={{ flexDirection: "column", alignItems: "stretch", gap: "0.25rem" }}>
                <StateHeader tag={state_tag} fullWidth />
                <div className="flex center-items gap--default" style={{ flexWrap: "wrap" }}>
                    <div className="submission-metric-view" style={{ flexShrink: 0 }}>
                        <h4>Submissions</h4>
                        <div>{visibleRows.length}/{sortedRows.length}</div>
                    </div>
                    <div className="submission-metric-view" style={{ flexShrink: 0 }}>
                        <h4>Samples</h4>
                        <div>{sampleCount}</div>
                    </div>
                    <div className="submission-metric-view" style={{ flexShrink: 0 }}>
                        <h4>Users</h4>
                        <div>{userCount}</div>
                    </div>
                </div>
            </div>
            <div style={{ overflowY: "auto", minHeight: 0, display: "flex", flexDirection: "column", gap: "0.3rem", paddingRight: "0.25rem" }}>
                {groupBySampleState ?
                    sampleStateGroupsOrdered.map((group) => {
                        const groupRows = sampleStateGroupRows(group)
                        if (groupRows.length === 0) return null
                        return <div key={_.isFinite(group) ? group : "none"} style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                            <div className="flex center-items gap--little" style={{ margin: "0.25rem 0 0.1rem 0" }}>
                                <span style={{ width: "0.6rem", height: "0.6rem", borderRadius: "50%", display: "inline-block", flexShrink: 0, background: sampleStateGroupColor(group) }} />
                                <span className="font-size--small" style={{ fontWeight: 600 }}>{sampleStateGroupName(group)}</span>
                                <span className="font-size--smallest" style={{ color: "#888" }}>
                                    {groupRows.length} submission{groupRows.length === 1 ? "" : "s"} · {_.sumBy(groupRows, "sample_count")} samples
                                </span>
                            </div>
                            {groupRows.map((row) => <OrganizeSubmissionCard key={row.submission_tag} row={row} maxTotalDays={maxTotalDays} isCurator={isCurator} showSampleStateInfo />)}
                        </div>
                    }) : null}
                {groupBySampleState && _.size(sampleStateGroups) === 0 && sortedRows.length > 0 ?
                    <div className="font-size--smallest" style={{ color: "#888" }}>Resolving the sample states ...</div> : null}
                {groupBySampleState ?
                    sortedRows.map((row) => <SampleStateGroupProbe key={row.submission_tag} submission_tag={row.submission_tag} onReport={reportSampleStateGroup} />) : null}
                {!groupBySampleState ?
                    visibleRows.map((row) => <OrganizeSubmissionCard key={row.submission_tag} row={row} maxTotalDays={maxTotalDays} isCurator={isCurator} />) : null}
                {sortedRows.length > DEFAULT_VISIBLE_PER_STATE ? (
                    <button className="basic-button basic-button--small" onClick={() => setShowAll(prev => !prev)}>
                        {showAll ? `Show top ${DEFAULT_VISIBLE_PER_STATE}` : `Show all (${hiddenCount} more)`}
                    </button>
                ) : null}
            </div>
        </div>
    )
}


/**
 * @description The Organize Submission view. Shows the submissions the facility has to work on,
 * i.e. the submissions in the open work states (awaiting samples, submitted, processed, measuring,
 * analysis). The states are arranged as columns, each listing its submissions (top 8 by default,
 * longest waiting first) with the assigned modular procedures, the user name, the number
 * of samples and a minimal bar plot of the duration in the current state.
 * A toggle additionally includes the submissions recently moved to DONE (within the last
 * two weeks); a second toggle restricts the board to submissions without an assigned
 * modular procedure. Curators can assign and unlink modular procedures directly.
 * @returns {JSX.Element}
 */
export function OrganizeSubmissions({ userRole }) {
    const [unassignedOnly, setUnassignedOnly] = useState(false)
    const [showRecentDone, setShowRecentDone] = useState(false)
    const [groupBySampleState, setGroupBySampleState] = useState(false)
    const [isPrintDialogOpen, setPrintDialogOpen] = useState(false)
    const [printRows, setPrintRows] = useState(undefined)
    const isCurator = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= CURATOR_ROLE
    const stateTagsParam = [...OPEN_STATE_TAGS, ...(showRecentDone ? [DONE_STATE_TAG] : [])].join(";")
    const { data, isLoading, isFetching, isError, error } = api.stats.submissionDurations.useGetCurrentStateDurations({ states: stateTagsParam }, { staleTime: 0 })
    if (isError) return <APIError error={error} />
    if (isLoading || isFetching) return <div className="submission__items__container">Loading...</div>
    const fetchedRows = _.isArray(data) ? data : []
    const allRows = showRecentDone
        ? fetchedRows.filter(row => row.state_tag !== DONE_STATE_TAG || row.duration_days <= RECENT_DONE_DAYS)
        : fetchedRows
    const rows = unassignedOnly ? allRows.filter(row => !_.isArray(row.procedures) || row.procedures.length === 0) : allRows
    const maxTotalDays = _.max(_.map(rows, row => getTotalDays(row.history))) || 0
    const rowsByState = _.groupBy(rows, "state_tag")
    const stateTags = _.sortBy(_.keys(rowsByState), _.toNumber)
    return (
        <div className="submission__items__container">
            <div className="submission__header__container">
                <h3>Organize Submissions ({rows.length}{unassignedOnly && rows.length !== allRows.length ? `/${allRows.length}` : ""})</h3>
                <div className="flex center-items gap--default">
                    <OptionButton isSelected={unassignedOnly} onClick={() => setUnassignedOnly(prev => !prev)}>
                        <span>Unassigned only</span>
                    </OptionButton>
                    <OptionButton isSelected={showRecentDone} onClick={() => setShowRecentDone(prev => !prev)}>
                        <span>Recently done</span>
                    </OptionButton>
                    <OptionButton isSelected={groupBySampleState} onClick={() => setGroupBySampleState(prev => !prev)}>
                        <span>Group submitted by sample state</span>
                    </OptionButton>
                    {isCurator ? (
                        <OptionButton isSelected={isPrintDialogOpen} onClick={() => setPrintDialogOpen(prev => !prev)}>
                            <span>Print</span>
                        </OptionButton>
                    ) : null}
                </div>
            </div>
            {rows.length === 0 ? <div>{unassignedOnly ? "No unassigned submissions. All planned!" : "No open submissions. All done!"}</div> : null}
            {groupBySampleState ?
                <div className="font-size--smallest" style={{ color: "#888" }}>
                    The SUBMITTED column is grouped by the processing state of the samples (the least advanced sample
                    of a submission decides the group) — the sample states are set on the samples tab of a submission.
                </div> : null}
            <div className="flex gap--default" style={{ alignItems: "flex-start", flexWrap: "wrap", overflowX: "auto" }}>
                {stateTags.map((state_tag) => (
                    <OrganizeStateColumn key={state_tag} state_tag={state_tag} rows={rowsByState[state_tag]} maxTotalDays={maxTotalDays} isCurator={isCurator}
                        groupBySampleState={groupBySampleState && _.toNumber(state_tag) === SUBMISSION_STATES.SUBMITTED} />
                ))}
            </div>
            {printRows !== undefined && printRows.length > 0 ? (
                <div className="organize-print-area">
                    <OrganizePrintView rows={printRows} onDone={() => setPrintRows(undefined)} />
                </div>
            ) : null}
            {isPrintDialogOpen ? (
                <PrintSubmissionsDialog
                    isOpen={isPrintDialogOpen}
                    onClose={() => setPrintDialogOpen(false)}
                    onPrint={(rows) => setPrintRows(rows)}
                />
            ) : null}
        </div>
    )
}
