import _ from "lodash"
import { useState, useEffect, useMemo, useCallback } from "react"
import { useQueries } from "@tanstack/react-query"
import { useNavigate, useParams, useSearchParams } from "react-router"
import { Callout, HTMLSelect, Tag } from "@blueprintjs/core"
import { api } from "@/api"
import { apiClient } from "@/api/client"
import { APIAxiosError } from "@/comps/core/base/states/APIError"
import { ConditionApplicationInput } from "@/comps/core/input/api/ConditionApplicationInput"
import { SubmissionInput } from "@/comps/core/input/api/SubmissionInput"
import { UserInput } from "@/comps/core/input/api/UserInput"
import { AttributeInput } from "@/comps/core/input/api/AttributeInput"
import { PlateColorDot, getPlateColor } from "@/comps/core/plates/PlateColorDot"
import { PlateCreateDialog } from "@/comps/admin/plates/PlateCreateDialog"
import { ProcedureTitle, formatExecutionTime, ExecutionStateChip, TinyXButton, isUserAtLeast, STATE_CHANGE_ROLE, submissionStateTag }
    from "@/comps/modularprocedures/Shared"
import { ExecutionReportButtons } from "@/comps/modularprocedures/ExecutionReport"
import {
    PlateGrid, downloadMetricsTemplate, parseMetricsFile, parseMetricsClipboard, ExecutionPlateExportDialog,
} from "@/comps/modularprocedures/ModularProcedureExecutionDialog"

const SUBMISSION_COLORS = ["#4051b5", "#238551", "#c87619", "#9d5bd2", "#48aff0", "#cd4246", "#8f99a8", "#2e7d32"]
const submissionColor = (index) => SUBMISSION_COLORS[index % SUBMISSION_COLORS.length]


/**
 * @description Warning label for submissions whose samples are not in the sample processing
 * state required by the module (e.g. LYSED) — rendered in the pooled-submission search and the
 * assigned submissions list of the execution setup. The submissions stay selectable (their
 * samples just cannot be placed into the run), so they are highlighted instead of hidden.
 * Returns null if the module has no required sample state or the submission matches it.
 * @returns {JSX.Element|null} The warning label.
 */
function SubmissionSampleStateLabel({ submission_tag, required_sample_state, onBlockedChange }) {
    const isEnabled = _.isString(submission_tag)
    const { data: sampleStates } = api.samples.processingStates.useGetSubmissionSampleProcessingStates(
        { tag: submission_tag }, { enabled: isEnabled, staleTime: 60000 })
    const { data: stateEnum } = api.samples.processingStates.useGetSampleProcessingStates(
        {}, { enabled: isEnabled })
    const entries = _.isArray(sampleStates) ? sampleStates : []
    const requiredTag = _.isString(required_sample_state) ? _.get(stateEnum, [required_sample_state, "tag"]) : undefined
    const nMatching = _.isNumber(requiredTag) ? entries.filter((entry) => entry.state_tag === requiredTag).length : 0
    // a required sample state only accepts submissions whose samples are ALL in that state
    const blocked = _.isNumber(requiredTag) && (entries.length === 0 || nMatching < entries.length)
    useEffect(() => {
        if (_.isFunction(onBlockedChange)) onBlockedChange(submission_tag, blocked)
    }, [submission_tag, blocked, onBlockedChange])
    if (!isEnabled) return null
    const stateNameOf = (state_tag) => _.findKey(stateEnum, (state) => state.tag === _.toInteger(state_tag)) || `state ${state_tag}`
    // compact summary of the samples' current processing states, e.g. "10x DIGESTED"
    const counts = _.toPairs(_.countBy(entries, "state_tag"))
    const summary = entries.length === 0 ? "no sample state" :
        counts.map(([state_tag, n]) => `${n}× ${stateNameOf(state_tag)}`).join(", ")
    if (blocked) return <span className="font-size--smallest" style={{ color: "#c87619", flexShrink: 0 }}
        title={`This module only accepts samples in the processing state ${required_sample_state}: ${nMatching} of ${entries.length} samples of this submission match.`}>
        ⚠ {nMatching}/{entries.length} in state {required_sample_state}
    </span>
    return <span className="font-size--smallest" style={{ color: "#888", flexShrink: 0 }}
        title={`Sample processing states of this submission: ${summary}`}>
        {summary}
    </span>
}


/**
 * @description The execution setup page: a three column workflow in the style of the Organize and
 * Modular Processes tabs. LEFT: the input plate with all assigned submissions on top (each in its
 * color so the samples are recognizable on the plate), further submissions can be pooled in, the
 * responsible user is assigned. MIDDLE: the module console — the description of the modular
 * process, its optional parameters (the condition applications applied per output well) and the
 * per-well input values of the declared input attributes. RIGHT: the output plate. The setup is a
 * saved draft: it can be saved anytime and continued later, or started (full validation) directly.
 * @returns {JSX.Element} The setup page.
 */
function AttributeTitle({ attribute_tag }) {
    const { data: attribute } = api.attributes.queryAttributes.useGetAttribute(
        { tag: attribute_tag }, { enabled: _.isString(attribute_tag), staleTime: 300000, retry: false })
    return <span>{_.isObject(attribute) && _.isString(attribute.text) ? attribute.text : attribute_tag}</span>
}

export function ExecutionSetupPage() {
    const { execution_tag } = useParams()
    const [searchParams] = useSearchParams()
    const navigate = useNavigate()
    const procedureFromQuery = searchParams.get("procedure")

    const { mutate: createDraft, isPending: createDraftIsPending, isError: createDraftIsError, error: createDraftError } =
        api.modularProcedures.execute.useCreateExecutionDraft()
    const { mutate: saveDraft, isPending: saveIsPending } = api.modularProcedures.execute.useSaveExecutionDraft()
    const { mutate: startDraft, isPending: startIsPending, isError: startIsError, error: startError } =
        api.modularProcedures.execute.useStartExecutionDraft()

    // entering without a draft tag: create one for the requested procedure and use it
    useEffect(() => {
        if (_.isString(execution_tag) || !_.isString(procedureFromQuery)) return
        createDraft({ tag: procedureFromQuery }, {
            onSuccess: (draftExecution) => navigate(`/modular-procedures/setup/${draftExecution.tag}`,
                { replace: true })
        })
    }, [execution_tag, procedureFromQuery])

    const { data: execution, isLoading, isError, error } = api.modularProcedures.execute.useGetModularProcedureExecution(
        { tag: execution_tag }, { enabled: _.isString(execution_tag), staleTime: 0 })
    const procedure_tag = execution?.procedure_tag || procedureFromQuery
    // started executions are immutable in the backend (only DRAFTs can be set up) - they are
    // inspected in the same three column layout with every control disabled
    const readOnly = _.isObject(execution) && execution.status !== "DRAFT"
    const { data: procedure } = api.modularProcedures.query.useGetModularProcedureByTag(
        { tag: procedure_tag }, { enabled: _.isString(procedure_tag), staleTime: 300000, retry: false })
    const { data: submissions, refetch: refetchSubmissions } = api.modularProcedures.query.useGetModularProcedureSubmissions(
        { tag: procedure_tag }, { enabled: _.isString(procedure_tag), staleTime: 30000, retry: false })
    const { mutate: unlinkSubmission } = api.modularProcedures.modify.useUnlinkModularProcedureFromSubmission()
    const { data: plates, refetch: refetchPlates } = api.plates.plates.useGetPlates()
    const [createPlateTarget, setCreatePlateTarget] = useState(null) // "input" | "output"

    const [inputPlateTag, setInputPlateTag] = useState(null)
    const [outputPlateTag, setOutputPlateTag] = useState(null)
    const [availableSamples, setAvailableSamples] = useState([])
    const [extraSubmissionTags, setExtraSubmissionTags] = useState([])
    // submissions pooled in via the picker whose samples do not match the procedure's required
    // sample processing state: reported by the per-item state label, disabled in the picker
    const [pooledBlockedTags, setPooledBlockedTags] = useState([])
    const handlePooledBlockedChange = useCallback((tag, blocked) => {
        setPooledBlockedTags((prev) => {
            const next = blocked ? (prev.includes(tag) ? prev : [...prev, tag]) : prev.filter((t) => t !== tag)
            return next.length === prev.length && _.every(next, (t, index) => t === prev[index]) ? prev : next
        })
    }, [])
    const [pickedSample, setPickedSample] = useState(null)
    const [inputWells, setInputWells] = useState({})
    const [selectedInputWell, setSelectedInputWell] = useState(null)
    const [outputWells, setOutputWells] = useState({})
    const [selectedOutputWell, setSelectedOutputWell] = useState(null)
    // QC run placement on the output plate: the selected QC standard (null = placement mode off).
    // Clicking a free output well places a QC run of that standard, clicking a QC well again removes it.
    const [qcPlaceStandardTag, setQCPlaceStandardTag] = useState(null)
    const [inputQcPlaceStandardTag, setInputQcPlaceStandardTag] = useState(null)
    // auto-placed QC wells: the sample-well interval after which a submission gets an additional
    // QC well, and the per-side result message of the last automatic placement
    const [qcSurroundInterval, setQcSurroundInterval] = useState(20)
    const [qcPlacementMessages, setQcPlacementMessages] = useState({ input: null, output: null })
    // the auto-place rotation per side: the standards cycled across the auto-placed QC wells
    // (empty = fall back to the click-placement standard of the side) and the per-side value of
    // the "add standard" select
    const [autoQcStandardTags, setAutoQcStandardTags] = useState({ input: [], output: [] })
    const [autoQcStandardToAdd, setAutoQcStandardToAdd] = useState({ input: "", output: "" })
    const { data: qcStandards } = api.performance.qcStandards.useGetQCStandards({})
    const [responsibleUserTags, setResponsibleUserTags] = useState([])
    const [metricStates, setMetricStates] = useState({
        OUTPUT: { metrics: [] },
        INPUT: { metrics: [] },
    })
    const [metricErrors, setMetricErrors] = useState({ OUTPUT: null, INPUT: null })
    const [fillRowsFirst, setFillRowsFirst] = useState(true)
    // the well hovered on either plate: hovering an input well rings its mapped output wells and
    // vice versa, so the transfer map can be read off the plates without consulting the table
    const [hoveredWell, setHoveredWell] = useState(null) // { side: "input" | "output", position }
    const inputPositionsOfOutput = (position) =>
        _.keys(inputWells).filter((inputPosition) =>
            (inputWells[inputPosition].output_positions || []).includes(position))
    const isInputWellHighlighted = (position) =>
        _.isObject(hoveredWell) && hoveredWell.side === "output" &&
        inputPositionsOfOutput(hoveredWell.position).includes(position)
    const isOutputWellHighlighted = (position) =>
        _.isObject(hoveredWell) && hoveredWell.side === "input" &&
        ((inputWells[hoveredWell.position] || {}).output_positions || []).includes(position)
    // the collapsible editable transfer map, hidden by default (the click/paint mapping on the
    // plates stays the primary interaction - typing well ids is the keyboard alternative)
    const [isMappingTableOpen, setIsMappingTableOpen] = useState(false)
    const [draftOutputCells, setDraftOutputCells] = useState({}) // row key -> typed output position

    // commits a typed output position of the transfer map table: re-maps the input well from its
    // old target to the typed one (validating the position, the plate bounds and the occupancy)
    const handleTableOutputCommit = (inputPosition, oldOutput, rawText) => {
        if (readOnly) return
        const rowKey = `${inputPosition}->${oldOutput || "new"}`
        const normalize = (position) => ((position || "").trim().toUpperCase() || "")
        const newPosition = normalize(rawText)
        const clearDraft = () => setDraftOutputCells((prev) => _.omit(prev, rowKey))
        if (newPosition === normalize(oldOutput)) { clearDraft(); return }
        if (newPosition.length === 0 && normalize(oldOutput).length > 0) {
            setInputWells((prev) => {
                const well = prev[inputPosition]
                return { ...prev, [inputPosition]: { ...well,
                    output_positions: (well.output_positions || []).filter((p) => p !== oldOutput) } }
            })
            setOutputWells((prev) => {
                const stillReferenced = _.some(inputWells, (well, p) =>
                    p !== inputPosition && (well.output_positions || []).includes(oldOutput))
                return stillReferenced ? prev : _.omit(prev, oldOutput)
            })
            clearDraft()
            return
        }
        if (!/^[A-Z]+[1-9][0-9]*$/.test(newPosition)) {
            setFillMessage(`'${rawText}' is not a well position (e.g. B2).`)
            return
        }
        const rowIndex = newPosition.charCodeAt(0) - 65
        const columnIndex = _.toInteger(newPosition.slice(1)) - 1
        const outputRows = outputPlate?.rows || 0
        const outputColumns = outputPlate?.columns || 0
        if (!_.isObject(outputPlate) || rowIndex < 0 || rowIndex >= outputRows || columnIndex < 0 || columnIndex >= outputColumns) {
            setFillMessage(`Well ${newPosition} is not on the ${(outputPlate && outputPlate.format) || "output"} plate.`)
            return
        }
        if (outputWellDisabled(newPosition)) {
            setFillMessage(`Output well ${newPosition} is already used — choose a free well.`)
            return
        }
        setInputWells((prev) => {
            const well = prev[inputPosition]
            const targets = (well.output_positions || []).filter((p) => p !== oldOutput)
            if (!targets.includes(newPosition)) targets.push(newPosition)
            return { ...prev, [inputPosition]: { ...well, output_positions: targets } }
        })
        setOutputWells((prev) => {
            const next = { ...prev }
            next[newPosition] = next[newPosition] || { condition_application_tags: [] }
            const stillReferenced = oldOutput && _.some(inputWells, (well, p) =>
                p !== inputPosition && (well.output_positions || []).includes(oldOutput))
            return stillReferenced ? next : (oldOutput ? _.omit(next, oldOutput) : next)
        })
        clearDraft()
        setFillMessage(null)
    }
    // per side and declared attribute: the trait (unit) the well values are recorded in — it
    // drives the value template (one line per well and selected trait) and the upload check
    const [metricTraitSelection, setMetricTraitSelection] = useState({ INPUT: {}, OUTPUT: {} })
    // values pasted from a spreadsheet (e.g. rows copied out of Excel) per side
    const [metricClipboards, setMetricClipboards] = useState({ INPUT: "", OUTPUT: "" })
    const [exportDialogProps, setExportDialogProps] = useState({ isOpen: false, side: null })
    const [fillMessage, setFillMessage] = useState(null)
    const [savedMessage, setSavedMessage] = useState(null)
    const [started, setStarted] = useState(false)

    // respect occupied wells: wells that already hold a run (runlists) and output wells blocked by
    // other executions (running or kept blocked); drafts block nothing
    const { data: occupiedInputWells } = api.plates.plates.useGetPlateOccupied(
        { tag: inputPlateTag }, { enabled: _.isString(inputPlateTag), staleTime: 15000 })
    const { data: occupiedOutputRunlistWells } = api.plates.plates.useGetPlateOccupied(
        { tag: outputPlateTag }, { enabled: _.isString(outputPlateTag), staleTime: 15000 })
    const { data: occupiedOutputExecutionWells } = api.modularProcedures.execute.useGetProcedurePlateOccupied(
        { tag: outputPlateTag }, { enabled: _.isString(outputPlateTag), staleTime: 15000 })
    // other curators may set up their own drafts on the same plate in parallel: drafts block
    // nothing, but their wells get a warning overlay — only the run that starts first gets them
    const { data: inputDraftWells } = api.modularProcedures.execute.useGetProcedurePlateDraftWells(
        { tag: inputPlateTag }, { enabled: _.isString(inputPlateTag), staleTime: 15000 })
    const { data: outputDraftWells } = api.modularProcedures.execute.useGetProcedurePlateDraftWells(
        { tag: outputPlateTag }, { enabled: _.isString(outputPlateTag), staleTime: 15000 })
    const foreignDraftPositions = (draftWells) => _.isPlainObject(draftWells) ?
        _.keys(draftWells).filter((position) =>
            _.uniq((draftWells[position] || []).filter((tag) => tag !== execution_tag)).length > 0) : []
    const inputDraftPositions = foreignDraftPositions(inputDraftWells)
    const outputDraftPositions = foreignDraftPositions(outputDraftWells)
    const inputWellDisabled = (position) => (_.isArray(occupiedInputWells) ? occupiedInputWells : [])
        .some((well) => well.position === position)
    const outputWellDisabled = (position) =>
        (_.isArray(occupiedOutputRunlistWells) ? occupiedOutputRunlistWells : []).some((well) => well.position === position)
        || (_.isArray(occupiedOutputExecutionWells) ? occupiedOutputExecutionWells : []).includes(position)

    const inputPlate = useMemo(() => _.find(plates, { tag: inputPlateTag }), [plates, inputPlateTag])
    const outputPlate = useMemo(() => _.find(plates, { tag: outputPlateTag }), [plates, outputPlateTag])

    // the measurable quantities are part of the module definition: the input/output attributes
    // declared by the procedure and their traits (the units). Nothing declared (e.g. a plain
    // digestion) - nothing to enter.
    const declaredAttributes = (side) => _.isArray(side === "INPUT" ?
        procedure?.input_attribute_tags : procedure?.output_attribute_tags) ?
        (side === "INPUT" ? procedure.input_attribute_tags : procedure.output_attribute_tags) : []
    const traitQueries = useQueries({
        queries: _.uniq([...declaredAttributes("INPUT"), ...declaredAttributes("OUTPUT")]).map((attribute_tag) => ({
            queryKey: ["traitsByTag", attribute_tag, 100],
            queryFn: () => apiClient.get(`/attributes/${attribute_tag}/traits`, { params: { tag: attribute_tag, limit: 100 } })
                .then((response) => response.data),
            staleTime: 300000, retry: false,
        }))
    })
    const traitsByAttribute = _.fromPairs(_.zip(_.uniq([...declaredAttributes("INPUT"), ...declaredAttributes("OUTPUT")]),
        traitQueries.map((query) => (_.isArray(query.data) ? query.data : []))))
    const sideTraitTags = (side) => _.flatten(declaredAttributes(side).map((attribute_tag) => traitsByAttribute[attribute_tag] || []))
    const traitAttributeMap = (side) => _.fromPairs(_.flatten(declaredAttributes(side).map((attribute_tag) =>
        (traitsByAttribute[attribute_tag] || []).map((trait_tag) => [trait_tag, attribute_tag]))))

    const plateMatches = (plate, format, type) =>
        (!format || plate?.format === format) &&
        (!type || (plate?.applications || []).some((application) => application.trait_text === type))
    const inputConstraint = { format: procedure?.input_plate_format, type: procedure?.input_plate_type }
    const outputConstraint = { format: procedure?.output_plate_format, type: procedure?.output_plate_type }
    const inputPlateOptions = (inputConstraint.format || inputConstraint.type) ?
        (plates || []).filter((plate) => plateMatches(plate, inputConstraint.format, inputConstraint.type)) : plates
    const outputPlateOptions = (outputConstraint.format || outputConstraint.type) ?
        (plates || []).filter((plate) => plateMatches(plate, outputConstraint.format, outputConstraint.type)) : plates

    // load the samples of the procedure's submissions + pooled extra submissions
    useEffect(() => {
        if (!_.isArray(submissions)) return
        let cancelled = false
        const allLinks = [
            ...submissions,
            ...extraSubmissionTags.map((tag) => ({ submission_tag: tag, submission_label: tag })),
        ]
        Promise.all(allLinks.map((link) =>
            apiClient.get(`/submissions/${link.submission_tag}/samples`)
                .then((res) => _.isArray(res.data) ? res.data : [])
                .catch(() => [])
                .then((tags) => tags.map((tag) => ({
                    tag, submission_tag: link.submission_tag,
                    submission_label: link.submission_label || link.submission_tag,
                })))
        )).then((results) => { if (!cancelled) setAvailableSamples(_.flatten(results)) })
        return () => { cancelled = true }
    }, [submissions, extraSubmissionTags])

    // load the saved design of the draft once
    const [loadedRevision, setLoadedRevision] = useState(null)
    useEffect(() => {
        if (!_.isObject(execution) || loadedRevision === execution) return
        setLoadedRevision(execution)
        setInputPlateTag(execution.input_plate_tag || null)
        setOutputPlateTag(execution.output_plate_tag || null)
        setInputWells(_.fromPairs((execution.input_wells || []).map((well) =>
            [well.position, { sample_tags: [...(well.sample_tags || [])], output_positions: [...(well.output_positions || [])],
                             qc_standard_tag: well.qc_standard_tag || null }])))
        setOutputWells(_.fromPairs((execution.output_wells || []).map((well) =>
            [well.position, { condition_application_tags: [...(well.condition_application_tags || [])],
                             qc_standard_tag: well.qc_standard_tag || null }])))
        setResponsibleUserTags(execution.responsible_user_tag ? [execution.responsible_user_tag] : [])
        const inputMetrics = (execution.input_well_metrics || [])
            .concat(_.flatten((execution.input_wells || []).map((well) => well.metrics || [])))
        const outputMetrics = _.flatten((execution.output_wells || []).map((well) => well.metrics || []))
        setMetricStates({
            INPUT: { metrics: inputMetrics.map((metric) => ({ position: metric.position, trait_tag: metric.trait_tag, value: metric.value })) },
            OUTPUT: { metrics: outputMetrics.map((metric) => ({ position: metric.position, trait_tag: metric.trait_tag, value: metric.value })) },
        })
    }, [execution, loadedRevision])

    // -------- handlers (same interaction semantics as the execution dialog) --------
    const handleInputWellClick = (position) => {
        if (readOnly) return
        if (inputWellDisabled(position)) return
        if (inputQcPlaceStandardTag) {
            setInputWells((prev) => {
                const existing = prev[position]
                if (existing?.qc_standard_tag) {
                    // clicking a QC well again removes it (same standard) or replaces the standard
                    if (existing.qc_standard_tag === inputQcPlaceStandardTag) return _.omit(prev, position)
                    return { ...prev, [position]: { ...existing, qc_standard_tag: inputQcPlaceStandardTag } }
                }
                if (existing && (existing.sample_tags || []).length > 0) return prev // never convert sample wells
                return { ...prev, [position]: { sample_tags: [], output_positions: [], qc_standard_tag: inputQcPlaceStandardTag } }
            })
            return
        }
        if (inputWells[position]?.qc_standard_tag) return // QC wells never take samples
        if (pickedSample !== null) {
            setInputWells((prev) => {
                const samples = prev[position]?.sample_tags || []
                if (samples.includes(pickedSample.tag)) return prev
                return { ...prev, [position]: { sample_tags: [...samples, pickedSample.tag], output_positions: prev[position]?.output_positions || [] } }
            })
            return
        }
        if (_.has(inputWells, position)) setSelectedInputWell(selectedInputWell === position ? null : position)
    }

    const handleInputWellDrop = (position, sample_tag) => {
        if (readOnly) return
        if (!_.isString(sample_tag) || sample_tag.length === 0) return
        if (inputWellDisabled(position)) return
        if (inputWells[position]?.qc_standard_tag) return
        setInputWells((prev) => {
            const samples = prev[position]?.sample_tags || []
            if (samples.includes(sample_tag)) return prev
            return { ...prev, [position]: { sample_tags: [...samples, sample_tag], output_positions: prev[position]?.output_positions || [] } }
        })
    }

    const handleClearInputWell = (position) => {
        if (readOnly) return
        setInputWells((prev) => _.omit(prev, position))
        if (selectedInputWell === position) setSelectedInputWell(null)
    }

    const toggleOutputMapping = (position) => {
        if (readOnly) return false
        if (outputWellDisabled(position)) return false
        if (outputWells[position]?.qc_standard_tag) return false
        if (selectedInputWell === null) return false
        const inputWell = inputWells[selectedInputWell]
        const mapped = inputWell?.output_positions || []
        const outputPositions = mapped.includes(position) ?
            mapped.filter((p) => p !== position) : [...mapped, position]
        setInputWells((prev) => ({ ...prev, [selectedInputWell]: { ...inputWell, output_positions: outputPositions } }))
        const hasOtherSources = _.some(inputWells, (well, p) =>
            p !== selectedInputWell && (well.output_positions || []).includes(position))
        if (outputPositions.length > 0 || hasOtherSources) {
            setOutputWells((prev) => ({ ...prev, [position]: prev[position] || { condition_application_tags: [] } }))
        } else {
            setOutputWells((prev) => _.omit(prev, position))
            if (selectedOutputWell === position) setSelectedOutputWell(null)
        }
        return true
    }

    const handleOutputWellClick = (position) => {
        if (!readOnly && qcPlaceStandardTag) {
            if (outputWellDisabled(position)) return
            setOutputWells((prev) => {
                const existing = prev[position]
                if (existing?.qc_standard_tag) {
                    // clicking a QC well again removes it (same standard) or replaces the standard
                    if (existing.qc_standard_tag === qcPlaceStandardTag) return _.omit(prev, position)
                    return { ...prev, [position]: { ...existing, qc_standard_tag: qcPlaceStandardTag } }
                }
                if (existing) return prev // never convert a sample well into a QC well
                return { ...prev, [position]: { condition_application_tags: [], qc_standard_tag: qcPlaceStandardTag } }
            })
            return
        }
        if (toggleOutputMapping(position)) return
        setSelectedOutputWell(selectedOutputWell === position ? null : position)
    }

    const handleOutputWellRightClick = (position) => {
        if (readOnly) return
        if (selectedInputWell !== null) { toggleOutputMapping(position); return }
        setOutputWells((prev) => _.omit(prev, position))
        if (selectedOutputWell === position) setSelectedOutputWell(null)
    }

    const handleAddConditionApplication = (ca_tag) => {
        if (readOnly || selectedOutputWell === null) return
        setOutputWells((prev) => {
            const well = prev[selectedOutputWell] || { condition_application_tags: [] }
            if (well.condition_application_tags.includes(ca_tag)) return prev
            return { ...prev, [selectedOutputWell]: { condition_application_tags: [...well.condition_application_tags, ca_tag] } }
        })
    }

    const updateMetricState = (side, updater) =>
        setMetricStates((prev) => ({ ...prev, [side]: updater(prev[side]) }))

    const handleRemoveMetric = (side) => (metric) => {
        if (readOnly) return
        return updateMetricState(side, (state) => ({ ...state, metrics: state.metrics.filter((m) => m !== metric) }))
    }

    const sideWellPositions = (side) => _.keys(side === "OUTPUT" ? outputWells : inputWells)
    const sideWellName = (side) => side === "OUTPUT" ? "output" : "input"

    const handleMetricsUpload = (side) => (event) => {
        if (readOnly) return
        setMetricErrors((prev) => ({ ...prev, [side]: null }))
        const file = event.target.files?.[0]
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
            try {
                const parsed = parseMetricsFile(String(reader.result), sideTraitTags(side), traitAttributeMap(side))
                const wells = sideWellPositions(side)
                const unknown = parsed.map((m) => m.position).filter((position) => !wells.includes(position))
                if (unknown.length > 0)
                    throw new Error(`Wells in the file are not ${sideWellName(side)} wells of this execution: ${unknown.join(", ")}`)
                updateMetricState(side, (state) => ({
                    ...state,
                    metrics: [
                        ...state.metrics.filter((m) => !parsed.some((p) => p.position === m.position && p.trait_tag === m.trait_tag)),
                        ...parsed.map((metric) => ({ ...metric, side }))],
                }))
            } catch (e) {
                setMetricErrors((prev) => ({ ...prev, [side]: e.message }))
            }
        }
        reader.readAsText(file)
        event.target.value = ""
    }

    // runlist-style sample assignment: the samples (in submission order) fill the free input
    // wells row by row or column by column - the placements stay editable afterwards (drag &
    // drop, click, right-click clear), e.g. to correct a sample that was mixed up
    const handleFillFreeWells = (separate) => {
        if (readOnly) return
        if (!_.isObject(inputPlate)) return
        setFillMessage(null)
        const rows = inputPlate.rows || 0
        const columns = inputPlate.columns || 0
        const rowLabelOf = (rowIndex) => String.fromCharCode(rowIndex + 65)
        const positionsInOrder = fillRowsFirst ?
            _.flatten(_.range(rows).map((rowIndex) =>
                _.range(columns).map((columnIndex) => `${rowLabelOf(rowIndex)}${columnIndex + 1}`))) :
            _.flatten(_.range(columns).map((columnIndex) =>
                _.range(rows).map((rowIndex) => `${rowLabelOf(rowIndex)}${columnIndex + 1}`)))
        const freeWells = positionsInOrder.filter((position) =>
            !inputWellDisabled(position) && !(inputWells[position]?.sample_tags || []).length
            && !inputWells[position]?.qc_standard_tag)
        const toPlace = _.flatten(submissionOrder.map((submission_tag) => unplacedBySubmission[submission_tag] || []))
        if (toPlace.length === 0) return
        // separate submissions: every submission starts in its own line (rows first: the next row
        // index, columns first: the next column - so the first samples all sit in row A)
        let assignments = null
        if (separate) {
            const lineOf = fillRowsFirst ?
                (position) => position.charCodeAt(0) - 65 :
                (position) => _.toInteger(position.slice(1)) - 1
            const freeByLine = {}
            freeWells.forEach((position) => {
                const line = lineOf(position)
                ;(freeByLine[line] = freeByLine[line] || []).push(position)
            })
            const maxLines = fillRowsFirst ? rows : columns
            const used = new Set()
            assignments = []
            let line = -1
            submissionOrder.forEach((submission_tag) => {
                const remaining = [...(unplacedBySubmission[submission_tag] || [])]
                if (remaining.length === 0) return
                line += 1
                while (remaining.length > 0 && line < maxLines) {
                    const candidates = (freeByLine[line] || []).filter((position) => !used.has(position))
                    if (candidates.length === 0) { line += 1; continue }
                    const take = Math.min(candidates.length, remaining.length)
                    for (let index = 0; index < take; index++) {
                        assignments.push([candidates[index], remaining[index].tag])
                        used.add(candidates[index])
                    }
                    remaining.splice(0, take)
                    if (remaining.length > 0) line += 1
                }
            })
        }
        const assignedPairs = separate ? assignments : freeWells.slice(0, toPlace.length).map((position, index) => [position, toPlace[index].tag])
        setInputWells((prev) => {
            const next = { ...prev }
            assignedPairs.forEach(([position, sample_tag]) => {
                next[position] = { sample_tags: [sample_tag], output_positions: next[position]?.output_positions || [] }
            })
            return next
        })
        if (toPlace.length > assignedPairs.length) {
            setFillMessage(`${assignedPairs.length} of ${toPlace.length} sample(s) placed — assign the remaining samples on further plates or move them manually.`)
        } else {
            setFillMessage(`Assigned ${toPlace.length} sample(s) filling ${fillRowsFirst ? "rows" : "columns"} first${separate ? " (separate submissions)" : ""}.`)
        }
    }

    // the pseudo execution handed to the shared plate export: the draft side data in the shape of
    // a stored execution (the output samples are derived from the transfer map)
    const exportExecution = () => {
        const outputSamples = {}
        _.forEach(inputWells, (well) => (well.output_positions || []).forEach((position) =>
            (well.sample_tags || []).forEach((tag) => {
                outputSamples[position] = outputSamples[position] || new Set()
                outputSamples[position].add(tag)
            })))
        return {
            procedure_tag, tag: (execution && execution.tag) || execution_tag,
            input_plate_tag: inputPlateTag, output_plate_tag: outputPlateTag,
            input_wells: _.map(inputWells, (well, position) => ({
                position, plate_tag: inputPlateTag, sample_tags: well.sample_tags || [],
                qc_standard_tag: well.qc_standard_tag || undefined })),
            output_wells: _.map(outputWells, (well, position) => ({
                position, plate_tag: outputPlateTag,
                sample_tags: [...(outputSamples[position] || [])],
                qc_standard_tag: well.qc_standard_tag || undefined })),
        }
    }

    const handleClearPlacements = () => {
        if (readOnly) return
        setInputWells({})
        setSelectedInputWell(null)
        setFillMessage(null)
    }

    const handleAutoMap = () => {
        if (readOnly) return
        const outputRows = outputPlate?.rows || 0
        const outputColumns = outputPlate?.columns || 0
        // mirror the input wells onto the same positions of the output plate - unmapped wells
        // get their 1:1 target; the mapped output positions become defined output wells
        // (without a defined output well the transfer map alone does nothing)
        const mapped = []
        const next = { ...inputWells }
        _.forEach(inputWells, (well, position) => {
            const rowIndex = position.charCodeAt(0) - 65
            const columnIndex = _.toInteger(position.slice(1)) - 1
            if (rowIndex < outputRows && columnIndex < outputColumns && (well.output_positions || []).length === 0
                && !outputWellDisabled(position) && !outputWells[position]?.qc_standard_tag) {
                next[position] = { ...well, output_positions: [position] }
                mapped.push(position)
            }
        })
        if (mapped.length === 0) return
        setInputWells(next)
        setOutputWells((prev) => {
            const nextOutput = { ...prev }
            mapped.forEach((position) => {
                nextOutput[position] = nextOutput[position] || { condition_application_tags: [] }
            })
            return nextOutput
        })
        setFillMessage(null)
    }

    // compact auto-mapping: the unmapped input wells are transferred to the free output wells
    // in fill order (rows or columns first) — unlike the 1:1 mirror this respects already
    // occupied output wells, e.g. on a half-full plate the outputs land after the used wells
    const handleAutoFillMap = () => {
        if (readOnly) return
        if (!_.isObject(outputPlate)) return
        const rows = outputPlate.rows || 0
        const columns = outputPlate.columns || 0
        const rowLabelOf = (rowIndex) => String.fromCharCode(rowIndex + 65)
        const positionsInOrder = fillRowsFirst ?
            _.flatten(_.range(rows).map((rowIndex) =>
                _.range(columns).map((columnIndex) => `${rowLabelOf(rowIndex)}${columnIndex + 1}`))) :
            _.flatten(_.range(columns).map((columnIndex) =>
                _.range(rows).map((rowIndex) => `${rowLabelOf(rowIndex)}${columnIndex + 1}`)))
        const neededPerWell = Math.max(procedure?.min_output_wells_per_sample || 1, 1)
        const usedOutputs = new Set(_.flatten(_.map(inputWells, (well) => well.output_positions || [])))
        const freeOutputs = positionsInOrder.filter((position) =>
            !usedOutputs.has(position) && !outputWellDisabled(position) && !outputWells[position]?.qc_standard_tag)
        const unmappedInputs = _.keys(inputWells)
            .filter((position) => (inputWells[position].output_positions || []).length === 0)
            .sort((a, b) => positionsInOrder.indexOf(a) - positionsInOrder.indexOf(b))
        let cursor = 0
        const assignments = []
        let shortage = false
        unmappedInputs.forEach((inputPosition) => {
            const targets = []
            while (targets.length < neededPerWell && cursor < freeOutputs.length) {
                targets.push(freeOutputs[cursor])
                cursor += 1
            }
            if (targets.length < neededPerWell) { shortage = true; return }
            assignments.push([inputPosition, targets])
        })
        if (assignments.length === 0) {
            setFillMessage(shortage ?
                "Not enough free output wells for a compact mapping — map the remaining input wells manually." :
                "Nothing to map — every input well already has its output target(s).")
            return
        }
        setInputWells((prev) => {
            const next = { ...prev }
            assignments.forEach(([inputPosition, targets]) =>
                next[inputPosition] = { ...next[inputPosition], output_positions: targets })
            return next
        })
        setOutputWells((prev) => {
            const nextOutput = { ...prev }
            assignments.forEach(([, targets]) => targets.forEach((position) => {
                nextOutput[position] = nextOutput[position] || { condition_application_tags: [] }
            }))
            return nextOutput
        })
        setFillMessage(shortage ?
            `Compact-mapped ${assignments.length} input well(s) — not enough free output wells for the rest, map them manually.` :
            `Compact-mapped ${assignments.length} input well(s) with ${neededPerWell} output well(s) each, filling ${fillRowsFirst ? "rows" : "columns"} first.`)
    }

    const handleAddExtraSubmission = (tag) => {
        if (readOnly) return
        if (!_.isString(tag) || tag.length === 0) return
        if (pooledBlockedTags.includes(tag)) return
        if (extraSubmissionTags.includes(tag) || (submissions || []).some((link) => link.submission_tag === tag)) return
        apiClient.get(`/submissions/${tag}/samples`)
            .then(() => setExtraSubmissionTags((prev) => prev.includes(tag) ? prev : [...prev, tag]))
            .catch(() => {})
    }
    const handleRemoveExtraSubmission = (tag) =>
        setExtraSubmissionTags((prev) => prev.filter((t) => t !== tag))

    // assigned (linked) submissions are unlinked from the procedure; extra pooled submissions are
    // only dropped from this execution setup - both right where they are listed
    const handleRemoveSubmission = (submission_tag) => {
        if (readOnly) return
        if (extraSubmissionTags.includes(submission_tag)) {
            handleRemoveExtraSubmission(submission_tag)
            return
        }
        if (!_.isString(procedure_tag)) return
        unlinkSubmission({ tag: procedure_tag, submission_tag }, { onSuccess: () => refetchSubmissions() })
    }

    const buildExecutionPayload = () => ({
        input_plate_tag: inputPlateTag, output_plate_tag: outputPlateTag,
        responsible_user_tag: responsibleUserTags[0],
        input_wells: _.map(inputWells, (well, position) => ({
            position, sample_tags: well.sample_tags, output_positions: well.output_positions || [],
            qc_standard_tag: well.qc_standard_tag || undefined
        })),
        output_wells: _.map(outputWells, (well, position) => ({
            position, condition_application_tags: well.condition_application_tags || [],
            qc_standard_tag: well.qc_standard_tag || undefined
        })),
        output_well_metrics: metricStates.OUTPUT.metrics.map((metric) => ({ ...metric, side: "OUTPUT" })),
        input_well_metrics: metricStates.INPUT.metrics.map((metric) => ({ ...metric, side: "INPUT" })),
    })

    // executions may only start when the declared per-well input values are complete: every
    // placed input well needs a value for every declared input attribute (in one of its traits)
    const inputPositions = _.keys(inputWells).filter((position) => !inputWells[position]?.qc_standard_tag)
    let missingInputValues = 0
    declaredAttributes("INPUT").forEach((attribute_tag) => {
        const attributeTraits = traitsByAttribute[attribute_tag] || []
        if (attributeTraits.length === 0) return
        inputPositions.forEach((position) => {
            if (!_.some(metricStates.INPUT.metrics,
                (metric) => metric.position === position && attributeTraits.includes(metric.trait_tag))) {
                missingInputValues += 1
            }
        })
    })
    const inputValuesMissing = inputPositions.length > 0 && missingInputValues > 0
    // the procedure declares how many output wells each sample may/should be transferred to:
    // duplicated (or missing) outputs are checked against that before the run can start — a
    // sample that ends up in several output wells without a declared duplication is flagged
    const minOutputs = procedure?.min_output_wells_per_sample || 1
    const maxOutputs = procedure?.max_output_wells_per_sample || null
    const outputsPerSample = {}
    _.forEach(inputWells, (well) =>
        (well.output_positions || []).forEach((position) =>
            (well.sample_tags || []).forEach((sample_tag) => {
                outputsPerSample[sample_tag] = outputsPerSample[sample_tag] || new Set()
                outputsPerSample[sample_tag].add(position)
            })))
    const samplesBelowMin = []
    const samplesAboveMax = []
    const samplesDuplicated = []
    new Set(_.flatten(_.map(inputWells, (well) => well.sample_tags))).forEach((sample_tag) => {
        const count = _.isSet(outputsPerSample[sample_tag]) ? outputsPerSample[sample_tag].size : 0
        if (count < minOutputs) samplesBelowMin.push(sample_tag)
        if (maxOutputs !== null && count > maxOutputs) samplesAboveMax.push(sample_tag)
        if (count > 1 && maxOutputs === null && minOutputs <= 1) samplesDuplicated.push(sample_tag)
    })
    const canExecute = inputPlateTag !== null && outputPlateTag !== null &&
        _.size(inputWells) > 0 && _.size(outputWells) > 0 &&
        _.every(inputWells, (well) => (well.output_positions || []).length > 0) &&
        !inputValuesMissing && samplesBelowMin.length === 0 && samplesAboveMax.length === 0
    // what is missing to start — shown next to the buttons so being stuck is self-explanatory
    const startBlockers = []
    if (!inputPlateTag) startBlockers.push("select the input plate")
    if (!outputPlateTag) startBlockers.push("select the output plate")
    if (_.size(inputWells) === 0) {
        if (inputPlateTag) startBlockers.push("place samples on the input plate")
    } else if (!_.every(inputWells, (well) => (well.output_positions || []).length > 0)) {
        startBlockers.push("map every input well to its output well(s)")
    } else if (_.size(outputWells) === 0) {
        startBlockers.push("map input wells to output wells")
    }
    if (samplesBelowMin.length > 0)
        startBlockers.push(`transfer every sample to at least ${minOutputs} output well(s) (${samplesBelowMin.length} sample(s) below)`)
    if (samplesAboveMax.length > 0)
        startBlockers.push(`remove duplicated output wells — the module declares at most ${maxOutputs} output well(s) per sample (${samplesAboveMax.length} sample(s) exceed it)`)
    if (inputValuesMissing) startBlockers.push(`fill in the per-well input values (${missingInputValues} well value(s) missing)`)
    const startButtonTitle = startBlockers.length > 0 ? `To start: ${startBlockers.join(" · ")}` : ""
    // conflicts with other curators' drafts on the same plates: drafts block nothing, so both
    // setups remain possible — the collision is warned about and the start decides (first wins)
    const draftConflictTags = (draftWells, positions) =>
        _.uniq(_.flatten(positions.map((position) =>
            ((draftWells || {})[position] || []).filter((tag) => tag !== execution_tag))))
    const inputDraftConflicts = _.intersection(_.keys(inputWells), inputDraftPositions)
    const inputConflictTags = draftConflictTags(inputDraftWells, inputDraftConflicts)
    const outputPositionsUsed = _.uniq([
        ..._.flatten(_.map(inputWells, (well) => well.output_positions || [])), ..._.keys(outputWells)])
    const outputDraftConflicts = _.intersection(outputPositionsUsed, outputDraftPositions)
    const outputConflictTags = draftConflictTags(outputDraftWells, outputDraftConflicts)

    const handleSave = () => {
        if (readOnly) return
        setSavedMessage(null)
        saveDraft({ tag: execution_tag, ...buildExecutionPayload() }, {
            onSuccess: () => setSavedMessage("Setup saved — continue anytime from the executions overview.")
        })
    }

    const handleStart = () => {
        if (readOnly) return
        setSavedMessage(null)
        saveDraft({ tag: execution_tag, ...buildExecutionPayload() }, {
            onSuccess: () => startDraft({ tag: execution_tag }, { onSuccess: () => setStarted(true) })
        })
    }

    // -------- derived view data --------
    const placedSampleTagSet = new Set(_.flatten(_.map(inputWells, (well) => well.sample_tags)))
    const sampleSubmissionIndex = {} // sample tag -> submission color index
    const submissionOrder = [...(submissions || []).map((link) => link.submission_tag), ...extraSubmissionTags]
    const submissionIndexOf = (submission_tag) => submissionOrder.indexOf(submission_tag)
    const sampleSubmissions = {} // sample tag -> submission tag
    availableSamples.forEach((sample) => { sampleSubmissions[sample.tag] = sample.submission_tag })
    const samplesOfSubmission = _.groupBy(availableSamples, "submission_tag")
    const unplacedBySubmission = _.fromPairs(submissionOrder.map((submission_tag) =>
        [submission_tag, (samplesOfSubmission[submission_tag] || []).filter((sample) => !placedSampleTagSet.has(sample.tag))]))
    // whole-well fill in the color(s) of the submission(s) whose samples sit in the well: a
    // well holding samples of several submissions is split proportionally (hard gradient stops)
    const wellFillStyle = (sample_tags) => {
        const tags = sample_tags || []
        if (tags.length === 0) return null
        const counts = _.countBy(tags.map((tag) => submissionIndexOf(sampleSubmissions[tag])))
        const groups = _.keys(counts).map((index) => ({ index: _.toInteger(index), n: counts[index] })).sort((a, b) => a.index - b.index)
        if (groups.length === 1) return { background: submissionColor(groups[0].index) }
        let acc = 0
        const stops = []
        groups.forEach((group) => {
            const start = (acc / tags.length) * 100
            acc += group.n
            const end = (acc / tags.length) * 100
            stops.push(`${submissionColor(group.index)} ${start.toFixed(1)}%`, `${submissionColor(group.index)} ${end.toFixed(1)}%`)
        })
        return { background: `linear-gradient(to right, ${stops.join(", ")})` }
    }
    // the hover tooltip of a placed input well (like the plate specific view in admin/plates):
    // every sample with its submission, plus the transfer targets of the well
    const wellTooltip = (position, well) => {
        const entries = (well.sample_tags || []).map((sample_tag) => `${sampleSubmissions[sample_tag] || "unknown submission"} : ${sample_tag}`)
        const outputs = (well.output_positions || []).join(", ")
        const qcStandard = _.isArray(qcStandards) ? qcStandards.find((std) => std.tag === well.qc_standard_tag) : null
        const parts = [entries.length > 0 ? `${position} — ${entries.join(", ")}` : null,
            well.qc_standard_tag ? `${position} — QC run: ${qcStandard ? `${qcStandard.name} (${qcStandard.vendor})` : well.qc_standard_tag}` : null,
            outputs.length > 0 ? `→ ${outputs}` : null]
        return parts.filter((part) => part).join(" ") || null
    }
    // the samples collected in an output well (derived from the transfer map) — the base of
    // its tooltip and of the whole-well fill, which uses the same submission colors as the
    // input plate so a sample is recognizable on both plates
    const outputSampleEntries = {}
    _.forEach(inputWells, (well) => (well.output_positions || []).forEach((position) =>
        (well.sample_tags || []).forEach((sample_tag) => {
            outputSampleEntries[position] = outputSampleEntries[position] || []
            outputSampleEntries[position].push(sample_tag)
        })))
    const outputWellTooltip = (position, well) => {
        const entries = _.uniq(outputSampleEntries[position] || []).map((sample_tag) =>
            `${sampleSubmissions[sample_tag] || "unknown submission"} : ${sample_tag}`)
        const cas = (well.condition_application_tags || []).join(", ")
        const qcStandard = _.isArray(qcStandards) ? qcStandards.find((std) => std.tag === well.qc_standard_tag) : null
        const parts = [entries.length > 0 ? `${position} — ${entries.join(", ")}` : null,
            well.qc_standard_tag ? `${position} — QC run: ${qcStandard ? `${qcStandard.name} (${qcStandard.vendor})` : well.qc_standard_tag}` : null,
            cas.length > 0 ? `parameters: ${cas}` : null]
        return parts.filter((part) => part).join(" ") || null
    }

    // the standards of the auto-place rotation of a side: the list built with the "Add" button,
    // or — while the list is empty — the click-placement standard of the side
    const autoStandardTagsOf = (side) => {
        const list = autoQcStandardTags[side] || []
        if (list.length > 0) return list
        const fallback = side === "input" ? inputQcPlaceStandardTag : qcPlaceStandardTag
        return _.isString(fallback) ? [fallback] : []
    }
    const addAutoQcStandard = (side) => {
        const tag = autoQcStandardToAdd[side]
        if (!_.isString(tag) || tag.length === 0) return
        setAutoQcStandardTags((prev) => ({ ...prev,
            [side]: (prev[side] || []).includes(tag) ? prev[side] : [...(prev[side] || []), tag] }))
        setAutoQcStandardToAdd((prev) => ({ ...prev, [side]: "" }))
    }
    const removeAutoQcStandard = (side, tag) =>
        setAutoQcStandardTags((prev) => ({ ...prev, [side]: (prev[side] || []).filter((t) => t !== tag) }))

    // auto-place QC wells: for every submission with placed samples on this side, QC wells are
    // added to the design — 2 per submission (its begin and end QC)
    // plus one intermediate after every qcSurroundInterval sample wells when the submission has
    // more sample wells than the interval. The standards of the side's rotation are cycled across
    // the placed wells in fill order. All QC wells are CLUSTERED TOGETHER in the last free
    // wells in fill order (the last row when filling rows first, the last column when filling
    // columns first) — the same placement as the runlist creator: the surrounding in measurement
    // order only exists for submission runlists (which may be scrambled), not by plate position.
    // Existing sample, QC and mapped wells are never touched; when the free wells do not
    // suffice, the number of placed QC wells is limited to the free wells.
    const handleAutoPlaceQCWells = (side) => {
        if (readOnly) return
        const standardTags = autoStandardTagsOf(side)
        if (standardTags.length === 0) return
        const plate = side === "input" ? inputPlate : outputPlate
        if (!_.isObject(plate)) return
        const rows = plate.rows || 0
        const columns = plate.columns || 0
        const rowLabelOf = (rowIndex) => String.fromCharCode(rowIndex + 65)
        const positionsInOrder = fillRowsFirst ?
            _.flatten(_.range(rows).map((rowIndex) =>
                _.range(columns).map((columnIndex) => `${rowLabelOf(rowIndex)}${columnIndex + 1}`))) :
            _.flatten(_.range(columns).map((columnIndex) =>
                _.range(rows).map((rowIndex) => `${rowLabelOf(rowIndex)}${columnIndex + 1}`)))
        const isFree = side === "input" ?
            (position) => !inputWellDisabled(position) && !inputWells[position]?.qc_standard_tag &&
                (inputWells[position]?.sample_tags || []).length === 0 &&
                (inputWells[position]?.output_positions || []).length === 0 :
            (position) => !outputWellDisabled(position) && !_.isObject(outputWells[position]) &&
                (outputSampleEntries[position] || []).length === 0 && !outputPositionsUsed.includes(position)
        const wellSamples = side === "input" ?
            _.mapValues(inputWells, (well) => well.sample_tags || []) : outputSampleEntries
        // the number of sample wells of every submission (a well holding several samples of
        // the same submission counts once)
        const wellCountBySubmission = {}
        positionsInOrder.forEach((position) => {
            _.uniq((wellSamples[position] || []).map((sample_tag) => sampleSubmissions[sample_tag]))
                .filter((submission_tag) => _.isString(submission_tag))
                .forEach((submission_tag) => {
                    wellCountBySubmission[submission_tag] = (wellCountBySubmission[submission_tag] || 0) + 1
                })
        })
        const interval = Math.max(0, _.toInteger(qcSurroundInterval) || 0)
        // desired QC wells: 2 per submission plus one intermediate after every interval sample
        // wells when the submission has more sample wells than the interval
        let desired = 0
        let nSubmissions = 0
        submissionOrder.forEach((submission_tag) => {
            const n = wellCountBySubmission[submission_tag] || 0
            if (n === 0) return
            nSubmissions += 1
            desired += 2 + (interval > 0 && n > interval ? Math.floor((n - 1) / interval) : 0)
        })
        const freePositions = positionsInOrder.filter((position) => isFree(position))
        // cluster all QC wells together in the LAST free wells in fill order
        const nPlace = Math.min(desired, freePositions.length)
        const placements = freePositions.slice(freePositions.length - nPlace)
        if (side === "input") {
            setInputWells((prev) => {
                const next = { ...prev }
                placements.forEach((position, k) => {
                    next[position] = { sample_tags: [], output_positions: [],
                        qc_standard_tag: standardTags[k % standardTags.length] }
                })
                return next
            })
        } else {
            setOutputWells((prev) => {
                const next = { ...prev }
                placements.forEach((position, k) => {
                    next[position] = { condition_application_tags: [],
                        qc_standard_tag: standardTags[k % standardTags.length] }
                })
                return next
            })
        }
        const skipped = desired - placements.length
        const rotation = standardTags.length > 1 ? ` (cycling ${standardTags.length} standards: ` +
            `${standardTags.map((tag) => {
                const std = _.isArray(qcStandards) ? qcStandards.find((s) => s.tag === tag) : null
                return std ? (std.prefix || std.name) : tag
            }).join(", ")})` : ""
        setQcPlacementMessages((prev) => ({ ...prev, [side]: desired === 0 ?
            "No placed samples on this plate yet — place the samples first." :
            `Placed ${placements.length} of ${desired} QC well(s) for ${nSubmissions} submission(s), ` +
            `clustered in the last free wells${rotation}${skipped > 0 ? ` — ${skipped} skipped (not enough free wells)` : ""}.` }))
    }

    // the three columns share the full width of the parent equally and stretch to its full
    // height; each column scrolls its own content
    const columnStyle = {
        flex: "1 1 0", minWidth: 0, border: "1px solid #ccc", borderRadius: "6px",
        background: "#fafafa", padding: "0.75rem", overflowY: "auto", display: "flex",
        flexDirection: "column", minHeight: 0
    }

    // the editable transfer map as a full-width, collapsible second row below the three columns:
    // one row per input well and output target (samples of the input well, its position and an
    // editable output position); hovering a row highlights the wells on the plates
    const renderTransferMapTable = () => {
        const rows = []
        _.forEach(inputWells, (well, inputPosition) => {
            if ((well.sample_tags || []).length === 0) return
            const outputs = (well.output_positions || []).length > 0 ? well.output_positions : [""]
            outputs.forEach((outputPosition) => rows.push({ inputPosition, outputPosition, samples: well.sample_tags }))
        })
        if (rows.length === 0) return null
        const nOutputs = _.size(_.uniq(_.flatten(_.map(inputWells, (well) => well.output_positions || []))))
        return <div style={{ borderTop: "1px solid #ccc", paddingTop: "0.5rem" }}>
            <div className="flex center-items" style={{ gap: "0.5rem" }}>
                <button className="basic-button basic-button--small"
                    onClick={() => setIsMappingTableOpen((prev) => !prev)}>
                    {isMappingTableOpen ? "▾" : "▸"} Transfer map
                </button>
                <span className="font-size--smallest" style={{ color: "#888" }}>
                    {rows.length} mapping row(s): {_.size(inputWells)} input well(s) → {nOutputs} output well(s)
                    {isMappingTableOpen ? " — type another output well (e.g. B2) to re-map a row" : ""}
                </span>
            </div>
            {isMappingTableOpen ? <div style={{ maxHeight: "30vh", overflowY: "auto", marginTop: "0.5rem" }}>
                <table style={{ borderCollapse: "collapse", width: "100%" }}>
                    <thead>
                        <tr style={{ textAlign: "left", borderBottom: "2px solid #ccc" }}>
                            <th className="padding--little">Sample tag(s)</th>
                            <th className="padding--little">Input well</th>
                            <th className="padding--little">Output well</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(({ inputPosition, outputPosition, samples }) => {
                            const rowKey = `${inputPosition}->${outputPosition || "new"}`
                            const draft = _.has(draftOutputCells, rowKey) ? draftOutputCells[rowKey] : (outputPosition || "")
                            return <tr key={rowKey}
                                style={{ borderBottom: "1px solid #eee", background: hoveredWell &&
                                    ((hoveredWell.side === "input" && hoveredWell.position === inputPosition) ||
                                     (hoveredWell.side === "output" && hoveredWell.position === outputPosition)) ? "#e8f4fd" : undefined }}
                                onMouseEnter={() => setHoveredWell({ side: "input", position: inputPosition })}
                                onMouseLeave={() => setHoveredWell(null)}>
                                <td className="padding--little font-size--small">{samples.join(", ")}</td>
                                <td className="padding--little font-size--small">{inputPosition}</td>
                                <td className="padding--little">
                                    {readOnly ? <span className="font-size--small">{outputPosition || "–"}</span> :
                                        <input className="text-input font-size--small" type="text" style={{ width: "5rem" }}
                                            placeholder="well?"
                                            value={draft}
                                            onChange={(e) => setDraftOutputCells((prev) => ({ ...prev, [rowKey]: e.target.value }))}
                                            onBlur={() => handleTableOutputCommit(inputPosition, outputPosition, draft)}
                                            onKeyDown={(e) => { if (e.key === "Enter") e.target.blur() }} />}
                                </td>
                            </tr>
                        })}
                    </tbody>
                </table>
            </div> : null}
        </div>
    }

    const renderMetricsSection = (side, title) => {
        const state = metricStates[side]
        const positions = sideWellPositions(side)
        const attributes = declaredAttributes(side)
        if (attributes.length === 0) return null
        const attributeTags = attributes
        // per attribute the trait (the unit, e.g. a duration unit) is selected once for all wells:
        // the template then comes pre-filled with this trait and only the values are entered
        const selectedTraitPairs = _.compact(attributeTags.map((attribute_tag) => {
            const trait_tag = metricTraitSelection[side][attribute_tag]
            return trait_tag ? { attribute_tag, trait_tag } : null
        }))
        const selectedTraits = selectedTraitPairs.map((pair) => pair.trait_tag)
        return <div style={{ borderTop: "1px dashed #ddd", marginTop: "0.5rem", paddingTop: "0.5rem" }}>
            <div className="font-size--small" style={{ fontWeight: 600 }}>{title}</div>
            <div className="font-size--smallest" style={{ color: "#888", margin: "0.25rem 0" }}>
                {readOnly ? "Declared by the module definition — the recorded per-well values are shown below." :
                    `Declared by the module definition — select the trait (unit) to record the values in,${positions.length > 0 ? " download the template, fill in the value per line and upload it" : " and place the wells to enter values"}.`}
            </div>
            {readOnly ? null : attributeTags.map((attribute_tag) =>
                <div key={attribute_tag} className="margin-top--little flex center-items" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
                    <span className="font-size--smallest" style={{ fontWeight: 600 }}><AttributeTitle attribute_tag={attribute_tag} />:</span>
                    <select className="text-input font-size--smallest" style={{ width: "auto", padding: "0.15rem" }}
                        value={metricTraitSelection[side][attribute_tag] || ""}
                        onChange={(e) => setMetricTraitSelection((prev) => ({
                            ...prev, [side]: { ...prev[side], [attribute_tag]: e.target.value || null } }))}>
                        <option value="">Select trait ...</option>
                        {(traitsByAttribute[attribute_tag] || []).map((trait_tag) =>
                            <option key={trait_tag} value={trait_tag}>{trait_tag}</option>)}
                    </select>
                </div>)}
            {!readOnly && positions.length > 0 ? <div className="flex center-items flex--wrap" style={{ gap: "0.35rem", marginTop: "0.35rem" }}>
                <button className="basic-button basic-button--small" disabled={selectedTraits.length === 0}
                    title={selectedTraits.length === 0 ? "Select the trait (unit) for every declared attribute first" : "One template line per well and selected trait — fill in the value column"}
                    onClick={() => downloadMetricsTemplate(positions, selectedTraitPairs)}>
                    Template
                </button>
                <label className={`basic-button basic-button--small ${selectedTraits.length === 0 ? "basic-button--excluded" : ""}`}
                    style={{ cursor: selectedTraits.length === 0 ? "not-allowed" : "pointer" }}>
                    Upload data
                    <input type="file" accept=".txt,.tsv,.csv" disabled={selectedTraits.length === 0}
                        style={{ display: "none" }} onChange={handleMetricsUpload(side)} />
                </label>
            </div> : null}
            {!readOnly && positions.length > 0 ? <div className="flex flex-column gap--tiny">
                <div className="font-size--smallest" style={{ color: "#888" }}>
                    ... or paste rows copied from Excel: well&nbsp;+&nbsp;value (select the trait first),
                    well&nbsp;+&nbsp;trait&nbsp;+&nbsp;value, or the template's four columns — a "well" header row is
                    detected automatically, and a single values column fills the wells in order.
                </div>
                <div className="flex gap--tiny">
                    <textarea className="text-input padding--tiny font-size--small" rows={2}
                        style={{ flex: 1 }} placeholder="A1<TAB>2.5"
                        value={metricClipboards[side]}
                        onChange={(event) => setMetricClipboards((prev) => ({ ...prev, [side]: event.target.value }))} />
                    <button className="basic-button basic-button--small" style={{ alignSelf: "flex-end" }}
                        disabled={metricClipboards[side].trim().length === 0}
                        onClick={() => {
                            try {
                                const parsed = parseMetricsClipboard(metricClipboards[side], {
                                    wellPositions: positions, selectedTraitPairs,
                                    allowedTraits: sideTraitTags(side), traitToAttribute: traitAttributeMap(side) })
                                if (parsed.length === 0) throw new Error("No values found in the pasted rows.")
                                updateMetricState(side, (prevState) => ({
                                    ...prevState,
                                    metrics: [
                                        ...prevState.metrics.filter((metric) => !parsed.some((p) =>
                                            p.position === metric.position && p.trait_tag === metric.trait_tag)),
                                        ...parsed.map((metric) => ({
                                            position: metric.position, trait_tag: metric.trait_tag,
                                            value: metric.value, side }))],
                                }))
                                setMetricClipboards((prev) => ({ ...prev, [side]: "" }))
                            } catch (e) {
                                setMetricErrors((prev) => ({ ...prev, [side]: e.message }))
                            }
                        }}>Paste values</button>
                </div>
            </div> : null}
            {metricErrors[side] ? <div className="font-size--small" style={{ color: "#cd4246" }}>{metricErrors[side]}</div> : null}
            {state.metrics.length > 0 ? <div style={{ marginTop: "0.35rem", maxHeight: "12vh", overflowY: "auto" }}>
                {state.metrics.map((metric) =>
                    <div key={`${metric.position}-${metric.trait_tag}`}
                        className="flex center-items justify-between" style={{ gap: "0.5rem" }}>
                        <span className="font-size--smallest"><strong>{metric.position}</strong> {metric.trait_tag}: {metric.value}</span>
                        {readOnly ? null :
                            <button className="basic-button basic-button--small"
                                onClick={() => handleRemoveMetric(side)(metric)}>×</button>}
                    </div>)}
            </div> : null}
        </div>
    }

    if (!_.isString(execution_tag) && !_.isString(procedureFromQuery)) {
        return <div className="padding--medium">No procedure given for the execution setup.</div>
    }
    if (createDraftIsPending || (isLoading && _.isString(execution_tag))) {
        return <div className="padding--medium">Opening the execution setup ...</div>
    }
    if (createDraftIsError) return <div className="padding--medium"><APIAxiosError error={createDraftError} /></div>
    if (isError) return <div className="padding--medium"><APIAxiosError error={error} /></div>

    const handlePlateCreated = (createdPlate) => {
        setCreatePlateTarget(null)
        refetchPlates()
        if (_.isObject(createdPlate) && _.isString(createdPlate.tag)) {
            if (createPlateTarget === "input") setInputPlateTag(createdPlate.tag)
            if (createPlateTarget === "output") setOutputPlateTag(createdPlate.tag)
        }
    }

    return <div className="div--expand padding--medium">
        {createPlateTarget !== null ?
            <PlateCreateDialog isOpen={true}
                onClose={() => setCreatePlateTarget(null)}
                onCreated={handlePlateCreated} /> : null}
        {started ? <div className="flex flex-column align-center padding--large gap--medium">
            <h3>Execution started</h3>
            <p className="font-size--small" style={{ color: "#888" }}>
                The run {_.isObject(execution) ? execution.tag : execution_tag} is running — its outcome
                (successful / failed / aborted) is confirmed on the executions overview.
            </p>
            <button className="basic-button basic-button--highlighted"
                onClick={() => navigate("/modular-procedures/executions")}>To the executions overview</button>
        </div> :
        <>
        <div className="flex justify-between center-items" style={{ padding: "1rem" }}>
            <div>
                <h3 style={{ margin: 0 }}>{readOnly ? "Execution inspection" : "Execution setup"} {_.isObject(execution) ?
                    <span className="font-size--small" style={{ color: "#888" }}>{execution.tag}</span> : null}</h3>
                <div className="flex center-items" style={{ gap: "0.5rem" }}>
                    <ProcedureTitle procedure_tag={procedure_tag} />
                    {_.isObject(execution) ? <ExecutionStateChip status={execution.status} /> : null}
                    {_.isObject(execution) ? <span className="font-size--smallest" style={{ color: "#888" }}>
                        created {formatExecutionTime(execution.created_at)}</span> : null}
                    {readOnly ? <span className="font-size--smallest" style={{ color: "#888" }}>
                        — read-only: started executions are immutable, every control is disabled</span> : null}
                </div>
            </div>
            <div className="flex center-items" style={{ gap: "0.5rem" }}>
                <button className="basic-button basic-button--small"
                    onClick={() => navigate("/modular-procedures/executions")}>Back to the executions overview</button>
                {readOnly ? <ExecutionReportButtons execution={execution} procedure={procedure} /> : null}
                {readOnly ? null : <>
                    <button disabled={saveIsPending || startIsPending}
                        className="basic-button" onClick={handleSave}>{saveIsPending ? "Saving..." : "Save setup"}</button>
                    <button disabled={saveIsPending || startIsPending || !canExecute}
                        className="basic-button basic-button--highlighted" title={startButtonTitle} onClick={handleStart}>
                        {startIsPending ? "Starting..." : "Start execution"}</button>
                </>}
            </div>
        </div>
        {!readOnly && startBlockers.length > 0 ? <div className="font-size--smallest" style={{ color: "#c87619", margin: "0 1rem 0.25rem 1rem" }}>
            Cannot start yet — {startBlockers.join(" · ")}
        </div> : null}
        {savedMessage ? <Callout intent="success" style={{ margin: "0 1rem" }}>{savedMessage}</Callout> : null}
        {startIsError ? <div className="padding--medium"><APIAxiosError error={startError} /></div> : null}

        <div className="div--expand flex flex-column" style={{ padding: "1rem", minHeight: "60vh", gap: "0.75rem" }}>
        <div className="flex div--expand" style={{ gap: "1rem", alignItems: "stretch", minHeight: 0 }}>
            {/* ---------------- LEFT: input plate + assigned submissions ---------------- */}
            <div style={columnStyle}>
                <h4 style={{ margin: "0 0 0.25rem 0" }}>
                    <span style={{ color: inputPlateTag ? "#238551" : "#c87619" }}>① Input plate</span>
                    <span className="font-size--smallest" style={{ color: "#888" }}>
                        {inputPlateTag ? "" : " — select or design the plate the samples were placed on"}
                    </span>
                </h4>
                <div className="flex center-items" style={{ gap: "0.5rem" }}>
                    <select className="text-input" style={{ flex: 1 }} value={inputPlateTag || ""}
                        disabled={readOnly}
                        onChange={(e) => { setInputPlateTag(e.target.value || null); setSelectedInputWell(null) }}>
                        <option value="">Select an added plate ...</option>
                        {(inputPlateOptions || []).map((plate) =>
                            <option key={plate.tag} value={plate.tag}>{plate.name} ({plate.format})</option>)}
                    </select>
                    {readOnly ? null :
                        <button className="basic-button basic-button--small" onClick={() => setCreatePlateTarget("input")}>New</button>}
                </div>
                {inputPlate ? <div className="font-size--smallest flex center-items" style={{ color: "#888", gap: "0.35rem", margin: "0.25rem 0" }}>
                    <PlateColorDot color={getPlateColor(inputPlate)} /> {inputPlate.name} · {inputPlate.format}
                </div> : null}
                {!readOnly && inputDraftConflicts.length > 0 ?
                    <Callout intent="warning" icon="warning-sign" style={{ margin: "0.25rem 0" }}>
                        Wells {inputDraftConflicts.join(", ")} on this plate are also set up in another
                        draft execution{inputConflictTags.length > 0 ? ` (${inputConflictTags.join(", ")})` : ""} —
                        coordinate before starting: only the run that starts first gets these wells.
                    </Callout> : null}

                <h4 style={{ margin: "0.75rem 0 0.25rem 0" }}>Assigned submissions</h4>
                {submissionOrder.map((submission_tag, index) => {
                    const unplaced = unplacedBySubmission[submission_tag] || []
                    return <div key={submission_tag} className="flex center-items justify-between"
                        style={{ gap: "0.5rem", padding: "0.2rem 0", borderBottom: "1px solid #eee" }}>
                        <span className="font-size--small flex center-items" style={{ gap: "0.35rem", minWidth: 0 }}>
                            <span style={{ width: "0.6rem", height: "0.6rem", borderRadius: "50%", display: "inline-block", flexShrink: 0,
                                background: submissionColor(index) }} />
                            {submission_tag}
                            {extraSubmissionTags.includes(submission_tag) ? <em className="font-size--smallest" style={{ color: "#888" }}>(added)</em> : null}
                            <SubmissionSampleStateLabel submission_tag={submission_tag} required_sample_state={procedure?.required_sample_state} />
                        </span>
                        <span className="font-size--smallest" style={{ color: "#888", flexShrink: 0 }}>
                            {`${unplaced.length} of ${(samplesOfSubmission[submission_tag] || []).length} unplaced`}
                        </span>
                        {readOnly ? null :
                            <TinyXButton
                                title={extraSubmissionTags.includes(submission_tag) ?
                                    `Drop ${submission_tag} from this execution` :
                                    `Unlink ${submission_tag} from ${procedure?.title || procedure_tag}`}
                                onClick={() => handleRemoveSubmission(submission_tag)} />}
                    </div>
                })}
                <div style={{ margin: "0.5rem 0" }}>
                {readOnly ? null : <>
                    <SubmissionInput
                        selected_submission_tags={extraSubmissionTags}
                        onSelect={(tag) => handleAddExtraSubmission(tag)}
                        state={submissionStateTag(procedure?.required_submission_state)}
                        renderExtra={(tag) => <SubmissionSampleStateLabel submission_tag={tag} required_sample_state={procedure?.required_sample_state} onBlockedChange={handlePooledBlockedChange} />}
                        isOptionDisabled={(tag) => pooledBlockedTags.includes(tag)}
                        minimal={true} />
                    {_.isString(procedure?.required_submission_state) ?
                        <div className="font-size--smallest" style={{ color: "#888" }}>
                            Only submissions in state {procedure.required_submission_state} can be pooled into this module.
                        </div> : null}
                    {_.isString(procedure?.required_sample_state) ?
                        <div className="font-size--smallest" style={{ color: "#888" }}>
                            This module only accepts samples in the processing state {procedure.required_sample_state} —
                            pooled submissions that do not match are disabled in the picker and cannot be selected into this run.
                        </div> : null}
                </>}
                </div>

                {inputPlate ? <>
                    <div style={{ marginTop: "0.5rem" }}>
                        <div className="font-size--small" style={{ fontWeight: 600, color: placedSampleTagSet.size > 0 ? "#238551" : "#c87619" }}>
                            ② Place the samples on the input plate
                        </div>
                        {readOnly ? null : <>
                        <div className="flex center-items flex--wrap" style={{ gap: "0.35rem", margin: "0.3rem 0" }}>
                            <div className="flex center-items" style={{ gap: "0.2rem" }}>
                                <button className={`basic-button basic-button--small ${fillRowsFirst ? "basic-button--selected" : ""}`}
                                    title="Fill A1, A2, A3 ... then B1, B2, B3"
                                    onClick={() => setFillRowsFirst(true)}>rows first</button>
                                <button className={`basic-button basic-button--small ${!fillRowsFirst ? "basic-button--selected" : ""}`}
                                    title="Fill A1, B1, C1 ... then A2, B2, C2"
                                    onClick={() => setFillRowsFirst(false)}>columns first</button>
                            </div>
                            <button className="basic-button basic-button--small"
                                title="Assign the unplaced samples (in submission order) to the free wells — like the runlist"
                                onClick={() => handleFillFreeWells(false)}>Fill empty wells</button>
                            <button className="basic-button basic-button--small"
                                title={`Each submission starts in its own ${fillRowsFirst ? "row" : "column"} — the first sample of every submission sits in ${fillRowsFirst ? "column 1" : "row A"}`}
                                onClick={() => handleFillFreeWells(true)}>Fill empty wells (separate submissions)</button>
                            {placedSampleTagSet.size > 0 ?
                                <button className="basic-button basic-button--small"
                                    onClick={handleClearPlacements}>Clear placements</button> : null}
                        </div>
                        {fillMessage ? <div className="font-size--smallest" style={{ color: "#c87619" }}>{fillMessage}</div> : null}
                        {pickedSample !== null ?
                            <div className="font-size--small" style={{ color: submissionColor(submissionIndexOf(pickedSample.submission_tag)) }}>
                                Placing "{pickedSample.tag}" — click one or more input wells
                                <button className="basic-button basic-button--small" style={{ marginLeft: "0.35rem" }}
                                    onClick={() => setPickedSample(null)}>unpick</button>
                            </div> :
                            <div className="font-size--smallest" style={{ color: "#888" }}>
                                {placedSampleTagSet.size} sample(s) placed — "Fill empty wells" assigns the samples in
                                submission order to the free wells (rows or columns first, like the runlist; "(separate
                                submissions)" starts every submission in its own row / column); afterwards
                                drag a sample onto a well (or click it, then wells) to change the placement, right-click
                                a well to clear it; crossed-out wells already hold a run.
                            </div>}
                        <div style={{ maxHeight: "18vh", overflowY: "auto" }}>
                            {submissionOrder.map((submission_tag, index) =>
                                (unplacedBySubmission[submission_tag] || []).map((sample) =>
                                    <button key={sample.tag} className="basic-button basic-button--small"
                                        title="Drag onto an input well, or click and then click wells"
                                        style={{ width: "100%", textAlign: "left", marginBottom: "0.15rem",
                                            borderLeft: `4px solid ${submissionColor(index)}`,
                                            background: pickedSample?.tag === sample.tag ? "#d8f0ff" : undefined,
                                            cursor: "grab" }}
                                        draggable={true}
                                        onDragStart={(e) => e.dataTransfer.setData("text/plain", sample.tag)}
                                        onClick={() => setPickedSample(pickedSample?.tag === sample.tag ? null : sample)}>
                                        {sample.tag}
                                    </button>))}
                        </div>
                        </>}
                    </div>
                    {!readOnly ? <>
                    <div className="flex center-items" style={{ gap: "0.5rem", margin: "0.25rem 0", flexWrap: "wrap" }}>
                        <HTMLSelect
                            value={inputQcPlaceStandardTag || ""}
                            onChange={(e) => setInputQcPlaceStandardTag(e.target.value || null)}
                            options={[
                                { value: "", label: "Place QC runs..." },
                                ...(_.isArray(qcStandards) ? qcStandards : []).map((std) => ({
                                    value: std.tag,
                                    label: `${std.name} (${std.vendor})${std.prefix ? ` - ${std.prefix}` : ""}`
                                }))
                            ]}
                        />
                        <span className="font-size--smallest" style={{ color: "#888" }}>
                            {inputQcPlaceStandardTag
                                ? "QC placement active: click free input wells to place a QC run (e.g. a digestion QC), click a QC well again to remove it."
                                : "Select a QC standard to place QC runs on the input plate."}
                        </span>
                    </div>
                    <div className="flex center-items" style={{ gap: "0.5rem", margin: "0.25rem 0", flexWrap: "wrap" }}>
                        <HTMLSelect
                            value={autoQcStandardToAdd.input || ""}
                            onChange={(e) => setAutoQcStandardToAdd((prev) => ({ ...prev, input: e.target.value }))}
                            options={[
                                { value: "", label: "Add standard to rotation..." },
                                ...(_.isArray(qcStandards) ? qcStandards : []).map((std) => ({
                                    value: std.tag,
                                    label: `${std.name} (${std.vendor})${std.prefix ? ` - ${std.prefix}` : ""}`
                                }))
                            ]}
                        />
                        <button className="basic-button basic-button--small"
                            disabled={!autoQcStandardToAdd.input || (autoQcStandardTags.input || []).includes(autoQcStandardToAdd.input)}
                            title="Add the standard to the auto-place rotation (cycled across the placed QC wells)"
                            onClick={() => addAutoQcStandard("input")}>Add</button>
                        {(autoQcStandardTags.input || []).map((tag, idx) => {
                            const std = _.isArray(qcStandards) ? qcStandards.find((s) => s.tag === tag) : null
                            return <Tag key={tag} minimal style={{ margin: "0.15rem 0.15rem 0 0" }}>
                                {idx + 1}. {std?.prefix || "QC"}{std ? ` - ${std.name}` : ""}
                                <button className="basic-button basic-button--small" style={{ marginLeft: "0.3rem", padding: "0 0.3rem" }}
                                    title="Remove from the auto-place rotation"
                                    onClick={() => removeAutoQcStandard("input", tag)}>×</button>
                            </Tag>
                        })}
                        <input type="number" min={0} className="text-input" style={{ width: "4rem" }}
                            value={qcSurroundInterval}
                            title="Auto-placed QC wells: one additional QC well per submission after every N of its sample wells (0 = only 2 per submission)"
                            onChange={(e) => setQcSurroundInterval(Math.max(0, _.toInteger(e.target.value) || 0))} />
                        <button className="basic-button basic-button--small" disabled={autoStandardTagsOf("input").length === 0}
                            title="Add QC wells for every submission with placed samples (2 per submission, plus one after every N sample wells when a submission has more samples than the interval) — the standards of the rotation list (or the click-placement standard while the list is empty) are cycled across the wells, all clustered together in the last free wells (last row / last column); existing sample/QC/mapped wells stay untouched"
                            onClick={() => handleAutoPlaceQCWells("input")}>Auto-place QC wells</button>
                    </div>
                    </> : null}
                    {qcPlacementMessages.input ?
                        <div className="font-size--smallest" style={{ color: "#c87619" }}>{qcPlacementMessages.input}</div> : null}
                    <PlateGrid plate={inputPlate} wells={inputWells} selectedWell={selectedInputWell}
                        onWellClick={handleInputWellClick} onWellAltClick={handleClearInputWell}
                        isWellDisabled={inputWellDisabled} onWellDrop={handleInputWellDrop}
                        isWellHighlighted={isInputWellHighlighted}
                        onWellHover={(position) => setHoveredWell(position === null ? null : { side: "input", position })}
                        isWellWarned={(position) => inputDraftPositions.includes(position)}
                        wellStyle={(position, well) => well.qc_standard_tag
                            ? { border: "2px solid #0f9960", background: "rgba(15, 153, 96, 0.25)" }
                            : wellFillStyle(well.sample_tags || [])}
                        wellTitle={wellTooltip}
                        renderWell={(well, position) => well && (_.size(well.sample_tags) > 0 || well.qc_standard_tag) ?
                            <span className="flex center-items" style={{ gap: "0.15rem", color: "#ffffff", fontWeight: 600,
                                textShadow: "0 0 2px rgba(0,0,0,0.95), 0 0 5px rgba(0,0,0,0.8)" }}>
                                <span className="font-size--smallest">{position}</span>
                                {well.qc_standard_tag ?
                                    <span className="font-size--smallest" style={{ opacity: 0.95 }}>QC</span> :
                                    <span style={{ opacity: 0.9 }}>{_.size(well.sample_tags)}</span>}
                                {(well.output_positions || []).length > 0 ?
                                    <span className="font-size--smallest" style={{ opacity: 0.8 }}>→{(well.output_positions || []).length}</span> : null}
                            </span> : ""} />
                    <div className="flex center-items flex--wrap" style={{ gap: "0.5rem", marginTop: "0.5rem" }}>
                        {readOnly ? null : <>
                        <button className="basic-button basic-button--small"
                            title="Mirror every unmapped input well onto its output position (skipping occupied wells)"
                            onClick={handleAutoMap}>Auto-map 1:1</button>
                        <button className="basic-button basic-button--small"
                            title="Fill the unmapped input wells into the free output wells (rows/columns first) — e.g. on a half-full plate the outputs land after the used wells"
                            onClick={handleAutoFillMap}>Auto-map free wells</button>
                        </>}
                        <button className="basic-button basic-button--small"
                            title="Download the sample -> well table of the input plate like the runlist export"
                            onClick={() => setExportDialogProps({ isOpen: true, side: "input" })}>Export input plate</button>
                        {selectedInputWell !== null ?
                            <span className="font-size--small" style={{ color: "#238551" }}>
                                Mapping input well <strong>{selectedInputWell}</strong> — click (or drag over) the
                                output wells to set the transfer targets
                                <button className="basic-button basic-button--small" style={{ marginLeft: "0.35rem" }}
                                    title="Finish the explicit mapping of this input well"
                                    onClick={() => setSelectedInputWell(null)}>done</button>
                            </span> :
                            <span className="font-size--smallest" style={{ color: "#888" }}>
                                {readOnly ? "Read-only inspection — hover the wells and the transfer map to see the design." :
                                    "Click an input well, then click / drag over output wells to map it — or unmap with right-click"}
                            </span>}
                    </div>
                </> : <div className="font-size--small" style={{ color: "#888", marginTop: "0.5rem" }}>Select an input plate first.</div>}

                <h4 style={{ margin: "0.75rem 0 0.25rem 0" }}>Responsible user</h4>
                <UserInput selected_users={responsibleUserTags} showLabel={false}
                    onUserSelect={readOnly ? () => {} : (callbackKey, user_tag) => setResponsibleUserTags(user_tag ? [user_tag] : [])} />
            </div>

        {/* ---------------- MIDDLE: the module console ---------------- */}
            <div style={columnStyle}>
                <h4 style={{ margin: "0 0 0.5rem 0" }}>
                    <span style={{ color: _.isObject(procedure) ? "#238551" : "#c87619" }}>② Modular Process</span>
                    {_.isNumber(procedure?.version) && procedure.version > 1 ?
                        <span className="font-size--small" style={{ color: "#888" }}> v{procedure.version}</span> : null}
                </h4>
                <div className="font-size--small" style={{ fontWeight: 600 }}>{procedure?.title || procedure_tag}</div>
                <div className="font-size--small" style={{ color: "#555" }}>{procedure?.description}</div>
                <div className="font-size--smallest" style={{ color: "#888", marginTop: "0.35rem" }}>
                    {[procedure?.input_plate_format ? `input format: ${procedure.input_plate_format}` : null,
                      procedure?.input_plate_type ? `input type: ${procedure.input_plate_type}` : null,
                      procedure?.output_plate_format ? `output format: ${procedure.output_plate_format}` : null,
                      procedure?.output_plate_type ? `output type: ${procedure.output_plate_type}` : null,
                      procedure?.pubmed_ids?.length ? `PubMed: ${procedure.pubmed_ids.join(", ")}` : null,
                      procedure?.min_output_wells_per_sample > 1 || procedure?.max_output_wells_per_sample ?
                          `${procedure.min_output_wells_per_sample || 1}-${procedure.max_output_wells_per_sample || "n"} output wells per sample` : null,
                      procedure?.required_submission_state ? `requires submissions in state ${procedure.required_submission_state}` : null,
                      procedure?.success_submission_state ? `success sets submissions to ${procedure.success_submission_state}` : null,
                      procedure?.required_sample_state ? `requires samples in state ${procedure.required_sample_state}` : null,
                      procedure?.success_sample_state ? `success sets samples to ${procedure.success_sample_state}` : null]
                        .filter((part) => part).join(" · ")}
                </div>

                {renderMetricsSection("INPUT", "Per-well input values (declared input attributes)")}

                <div style={{ borderTop: "1px dashed #ddd", marginTop: "0.5rem", paddingTop: "0.5rem" }}>
                    <div className="font-size--small" style={{ fontWeight: 600 }}>Optional parameters per output well</div>
                    <div className="font-size--smallest" style={{ color: "#888", margin: "0.25rem 0" }}>
                        {readOnly ? "Select an output well on the right to see the condition applications of this module that were applied to it." :
                            "Select an output well on the right, then add the condition applications of this module (e.g. heat treatment) that were applied to it."}
                    </div>
                    {readOnly ? null :
                        <ConditionApplicationInput
                            selected_ca_tags={selectedOutputWell !== null ? outputWells[selectedOutputWell]?.condition_application_tags || [] : []}
                            onSelect={handleAddConditionApplication}
                            samples_only={false}
                            placeholder={selectedOutputWell !== null ? `Add parameter to ${selectedOutputWell}` : "Select an output well"} />}
                    {selectedOutputWell !== null && (outputWells[selectedOutputWell]?.condition_application_tags || []).map((ca_tag) =>
                        <Tag key={ca_tag} minimal style={{ margin: "0.15rem 0.15rem 0 0" }}>{ca_tag}</Tag>)}
                </div>

                {renderMetricsSection("OUTPUT", "Measured result values (often only known after the run — they can also be added later from the executions overview)")}
            </div>

            {/* ---------------- RIGHT: the output plate ---------------- */}
            <div style={columnStyle}>
                <h4 style={{ margin: "0 0 0.5rem 0" }}>
                    <span style={{ color: outputPlateTag ? "#238551" : "#c87619" }}>③ Output plate</span>
                    <span className="font-size--smallest" style={{ color: "#888" }}>
                        {outputPlateTag ? "" : " — select the plate the samples are transferred to"}
                    </span>
                </h4>
                <div className="flex center-items" style={{ gap: "0.5rem" }}>
                    <select className="text-input" style={{ flex: 1 }} value={outputPlateTag || ""}
                        disabled={readOnly}
                        onChange={(e) => { setOutputPlateTag(e.target.value || null); setSelectedOutputWell(null) }}>
                        <option value="">Select an added plate ...</option>
                        {(outputPlateOptions || []).map((plate) =>
                            <option key={plate.tag} value={plate.tag}>{plate.name} ({plate.format})</option>)}
                    </select>
                    {readOnly ? null :
                        <button className="basic-button basic-button--small" onClick={() => setCreatePlateTarget("output")}>New</button>}
                </div>
                {_.isString(inputPlateTag) && inputPlateTag === outputPlateTag ?
                    <Callout intent="warning" icon="warning-sign" style={{ margin: "0.5rem 0" }}>
                        The input and output plate are the same — usually the samples are transferred to a
                        different plate. This is only correct if the module re-arranges or pools samples into
                        (free) wells of the very same plate; double-check the transfer map before starting.
                    </Callout> : null}
                {!readOnly && outputDraftConflicts.length > 0 ?
                    <Callout intent="warning" icon="warning-sign" style={{ margin: "0.5rem 0" }}>
                        The output wells {outputDraftConflicts.join(", ")} are also set up in another
                        draft execution{outputConflictTags.length > 0 ? ` (${outputConflictTags.join(", ")})` : ""} —
                        coordinate before starting: only the run that starts first gets these wells.
                    </Callout> : null}
                {samplesDuplicated.length > 0 ?
                    <Callout intent="warning" icon="duplicate" style={{ margin: "0.5rem 0" }}>
                        {samplesDuplicated.length} sample(s) are mapped to more than one output well although
                        this module does not declare a duplication of the sample numbers — check the transfer map
                        unless pooling several samples into the same outputs was intended.
                    </Callout> : null}
                {outputPlate ? <>
                    {!readOnly ? <>
                    <div className="flex center-items" style={{ gap: "0.5rem", margin: "0.25rem 0", flexWrap: "wrap" }}>
                        <HTMLSelect
                            value={qcPlaceStandardTag || ""}
                            onChange={(e) => setQCPlaceStandardTag(e.target.value || null)}
                            options={[
                                { value: "", label: "Place QC runs..." },
                                ...(_.isArray(qcStandards) ? qcStandards : []).map((std) => ({
                                    value: std.tag,
                                    label: `${std.name} (${std.vendor})${std.prefix ? ` - ${std.prefix}` : ""}`
                                }))
                            ]}
                        />
                        <span className="font-size--smallest" style={{ color: "#888" }}>
                            {qcPlaceStandardTag
                                ? "QC placement active: click free output wells to place a QC run, click a QC well again to remove it."
                                : "Select a QC standard to place QC runs on the output plate."}
                        </span>
                    </div>
                    <div className="flex center-items" style={{ gap: "0.5rem", margin: "0.25rem 0", flexWrap: "wrap" }}>
                        <HTMLSelect
                            value={autoQcStandardToAdd.output || ""}
                            onChange={(e) => setAutoQcStandardToAdd((prev) => ({ ...prev, output: e.target.value }))}
                            options={[
                                { value: "", label: "Add standard to rotation..." },
                                ...(_.isArray(qcStandards) ? qcStandards : []).map((std) => ({
                                    value: std.tag,
                                    label: `${std.name} (${std.vendor})${std.prefix ? ` - ${std.prefix}` : ""}`
                                }))
                            ]}
                        />
                        <button className="basic-button basic-button--small"
                            disabled={!autoQcStandardToAdd.output || (autoQcStandardTags.output || []).includes(autoQcStandardToAdd.output)}
                            title="Add the standard to the auto-place rotation (cycled across the placed QC wells)"
                            onClick={() => addAutoQcStandard("output")}>Add</button>
                        {(autoQcStandardTags.output || []).map((tag, idx) => {
                            const std = _.isArray(qcStandards) ? qcStandards.find((s) => s.tag === tag) : null
                            return <Tag key={tag} minimal style={{ margin: "0.15rem 0.15rem 0 0" }}>
                                {idx + 1}. {std?.prefix || "QC"}{std ? ` - ${std.name}` : ""}
                                <button className="basic-button basic-button--small" style={{ marginLeft: "0.3rem", padding: "0 0.3rem" }}
                                    title="Remove from the auto-place rotation"
                                    onClick={() => removeAutoQcStandard("output", tag)}>×</button>
                            </Tag>
                        })}
                        <input type="number" min={0} className="text-input" style={{ width: "4rem" }}
                            value={qcSurroundInterval}
                            title="Auto-placed QC wells: one additional QC well per submission after every N of its sample wells (0 = only 2 per submission)"
                            onChange={(e) => setQcSurroundInterval(Math.max(0, _.toInteger(e.target.value) || 0))} />
                        <button className="basic-button basic-button--small" disabled={autoStandardTagsOf("output").length === 0}
                            title="Add QC wells for every submission with placed samples (2 per submission, plus one after every N sample wells when a submission has more samples than the interval) — the standards of the rotation list (or the click-placement standard while the list is empty) are cycled across the wells, all clustered together in the last free wells (last row / last column); existing sample/QC/mapped wells stay untouched"
                            onClick={() => handleAutoPlaceQCWells("output")}>Auto-place QC wells</button>
                    </div>
                    </> : null}
                    {qcPlacementMessages.output ?
                        <div className="font-size--smallest" style={{ color: "#c87619" }}>{qcPlacementMessages.output}</div> : null}
                    <PlateGrid plate={outputPlate} wells={outputWells} selectedWell={selectedOutputWell}
                        onWellClick={handleOutputWellClick} onWellAltClick={handleOutputWellRightClick}
                        isWellDisabled={outputWellDisabled}
                        isWellHighlighted={isOutputWellHighlighted}
                        onWellHover={(position) => setHoveredWell(position === null ? null : { side: "output", position })}
                        isWellWarned={(position) => outputDraftPositions.includes(position)}
                        paintMode={selectedInputWell !== null}
                        wellTitle={outputWellTooltip}
                        wellStyle={(position, well) => well.qc_standard_tag
                            ? { border: "2px solid #0f9960", background: "rgba(15, 153, 96, 0.25)" }
                            : wellFillStyle(outputSampleEntries[position] || [])}
                        renderWell={(well, position) => well ?
                            <span className="flex center-items" style={{ gap: "0.15rem", color: "#ffffff", fontWeight: 600,
                                textShadow: "0 0 2px rgba(0,0,0,0.95), 0 0 5px rgba(0,0,0,0.8)" }}>
                                <span className="font-size--smallest">{position}</span>
                                {well.qc_standard_tag ?
                                    <span className="font-size--smallest" style={{ opacity: 0.95 }}>QC</span> :
                                    (outputSampleEntries[position] || []).length > 0 ?
                                        <span style={{ opacity: 0.9 }}>{_.size(outputSampleEntries[position])}</span> : null}
                                <span className="font-size--smallest" style={{ opacity: 0.75 }}>CA{well.condition_application_tags.length}</span>
                            </span> : ""} />
                    <div className="font-size--smallest" style={{ color: "#888", marginTop: "0.25rem" }}>
                        {readOnly ? "Read-only inspection — click an output well to see its samples and parameters in the tooltips." :
                            "Select an input well (left) and click/drag over output wells to map it — mapping" +
                            " several input wells onto the same output well pools them; right-click removes a well."}
                    </div>
                    <button className="basic-button basic-button--small" style={{ marginTop: "0.25rem" }}
                        title="Download the sample -> well table of the output plate like the runlist export"
                        onClick={() => setExportDialogProps({ isOpen: true, side: "output" })}>Export output plate</button>
                </> : <div className="font-size--small" style={{ color: "#888", marginTop: "0.5rem" }}>Select an output plate.</div>}
            </div>
        </div>
        {renderTransferMapTable()}
        </div>
        <ExecutionPlateExportDialog
            isOpen={exportDialogProps.isOpen} side={exportDialogProps.side}
            execution={exportExecution()}
            onClose={() => setExportDialogProps({ isOpen: false, side: null })} />
        </>}
    </div>
}
