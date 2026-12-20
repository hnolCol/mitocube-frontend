import { Callout } from "@blueprintjs/core";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import _ from "lodash";
import { api } from "@/api";
import { APIAxiosError } from "@/comps/core/base/states/APIError";
import { ConditionApplicationInput } from "@/comps/core/input/api/ConditionApplicationInput";
import { ConditionApplicationsView } from "@/comps/core/base/condition_applications/ConditionApplicationView";
import { TinyXButton } from "@/comps/modularprocedures/Shared";
import { AttributesInput } from "@/comps/core/input/api/DatasetAttributeInput";
import { DatasetAttributeView } from "@/comps/core/base/attributes/DatasetAttributeView";
import { findAndInsertTree, findChildrenByPath, findPath, deleteByPath, checkPathExists, addIDToPath, findNode } from "@/comps/submission/new/sample_attributes/select/SamplesAttributeWrapper";
import { getRandomID } from "@/services/random";
import { ProtocolMinimalItem } from "@/comps/admin/protocols/ProtocolMinimalItem";
import { AttributeInput } from "@/comps/core/input/api/AttributeInput";
import { SUBMISSION_STATES } from "@/comps/modularprocedures/Shared";
import { TabNavigation } from "@/comps/submission/new/panels/TabNavigation";

const INIT_PROCEDURE = { title: "", description: "", condition_application_tags: [], condition_application_trees: [], protocol_tags: [],
    input_plate_format: "", input_plate_type: "", output_plate_format: "", output_plate_type: "",
    input_attribute_tags: [], output_attribute_tags: [], success_submission_state: "",
    required_submission_state: "", success_sample_state: "", required_sample_state: "",
    pubmed_ids: "", min_output_wells_per_sample: "", max_output_wells_per_sample: "" }

const SUBMISSION_STATE_OPTIONS = ["PROCESSED", "MEASURING", "ANALYSIS", "DONE"]

// the tabs of the module definition, in scheme of the new submission page (see TabStack):
// basics first, then the parameters, the protocols, the plate/attribute constraints and the
// submission state workflow with the publication references
const PROCEDURE_TABS = {
    "basics": "Basics",
    "condition_applications": "Parameters",
    "protocols": "Protocols",
    "plates_attributes": "Plates & Attributes",
    "states_references": "States & Refs",
}


/**
 * Form to create a new modular procedure or edit an existing draft.
 * Published modular procedures are immutable and cannot be edited.
 */
export function ModularProcedureForm({ procedure_tag, isPending, isError, error, onSubmit, onCancel }) {

    const isEditMode = _.isString(procedure_tag)
    const [procedure, setProcedure] = useState(INIT_PROCEDURE)
    const { data: sampleProcessingStates } = api.samples.processingStates.useGetSampleProcessingStates()
    const sampleStateNames = _.keys(sampleProcessingStates)
    const [protocolSearchString, setProtocolSearchString] = useState("")
    const [tabKey, setTabKey] = useState({ current: "basics", prev: undefined })

    const { data: existingProcedure, isSuccess } = api.modularProcedures.query.useGetModularProcedureByTag(
        { tag: procedure_tag }, { enabled: isEditMode })

    const { data: protocol_tags } = api.protocols.query.useGetProtocolsByQuery(
        { search_string: protocolSearchString, limit: 30 }, { enabled: true })
    const { data: plateOptions } = api.plates.plates.useGetPlateOptions({})
    // the plate options come from the storage attribute group: the traits of the format attribute
    // (values like '8x12') define the container formats, the traits of the other attributes are
    // the selectable plate types (e.g. a container material)
    const formatTraits = _.flatten((plateOptions?.attributes || []).filter((attribute) => attribute.is_format).map((attribute) => attribute.traits))
    const typeTraits = _.flatten((plateOptions?.attributes || []).filter((attribute) => !attribute.is_format).map((attribute) => attribute.traits))

    useEffect(() => {
        if (isEditMode && isSuccess && _.isObject(existingProcedure)) {
            setProcedure({
                title: existingProcedure.title || "",
                description: existingProcedure.description || "",
                condition_application_tags: existingProcedure.condition_application_tags || [],
                condition_application_trees: [],
                protocol_tags: existingProcedure.protocol_tags || [],
                input_plate_format: existingProcedure.input_plate_format || "",
                input_plate_type: existingProcedure.input_plate_type || "",
                output_plate_format: existingProcedure.output_plate_format || "",
                output_plate_type: existingProcedure.output_plate_type || "",
                input_attribute_tags: existingProcedure.input_attribute_tags || [],
                output_attribute_tags: existingProcedure.output_attribute_tags || [],
                success_submission_state: existingProcedure.success_submission_state || "",
                required_submission_state: existingProcedure.required_submission_state || "",
                success_sample_state: existingProcedure.success_sample_state || "",
                required_sample_state: existingProcedure.required_sample_state || "",
                pubmed_ids: (existingProcedure.pubmed_ids || []).join(", "),
                min_output_wells_per_sample: _.toString(existingProcedure.min_output_wells_per_sample || ""),
                max_output_wells_per_sample: _.toString(existingProcedure.max_output_wells_per_sample || "")
            })
        }
    }, [isEditMode, isSuccess, existingProcedure])

    const handleSelectConditionApplication = (ca_tag) => {
        setProcedure((prev) => {
            const tags = prev.condition_application_tags.includes(ca_tag) ?
                prev.condition_application_tags.filter((tag) => tag !== ca_tag) :
                [...prev.condition_application_tags, ca_tag]
            return { ...prev, condition_application_tags: tags }
        })
    }

    // hierarchical condition application definition, reusing the submission insert machinery
    // (AttributesInput + DatasetAttributeView/TraitWithValueInput with its attribute checks)
    const referenceID = useMemo(() => getRandomID(), [])

    const getSelectionByPath = (path) => findChildrenByPath(procedure.condition_application_trees, path)

    const handleTraitSelectionHierarchy = (path, rowIndex, enforceSingleVariantPerGroup = false,
                                            replaceChildrenAtLeaf = false, singleTrait = false, checkExists = false) => {
        path = addIDToPath(path, referenceID)
        const selected_traits = procedure.condition_application_trees.slice()
        const pathExists = checkPathExists(selected_traits, path, true)
        const isValueInput = _.last(path).type === "trait" && _.has(_.last(path), "value") && _.isString(_.last(path).value)
        if (checkExists && pathExists && !isValueInput) {
            deleteByPath(selected_traits, path, true)
        } else {
            findAndInsertTree(selected_traits, path, {
                enforceSingleVariantPerGroup,
                replaceChildrenAtLeaf,
                singleTrait
            })
        }
        setProcedure((prev) => ({ ...prev, condition_application_trees: selected_traits }))
    }

    const handleTraitRemove = (path) => {
        const selected_traits = procedure.condition_application_trees.slice()
        deleteByPath(selected_traits, path, false)
        setProcedure((prev) => ({ ...prev, condition_application_trees: selected_traits }))
    }

    const checkAttributeRequiredTraits = (attribute_tag, trait_tags, id) => {
        const selected_traits = procedure.condition_application_trees.slice()
        const foundNode = trait_tags.map((trait_tag) => findNode(selected_traits, "trait", trait_tag, id))
        return _.some(foundNode)
    }

    const makeAttributeTagHandler = (field) => (attribute_tag) => {
        setProcedure((prev) => prev[field].includes(attribute_tag) ?
            { ...prev, [field]: prev[field].filter((tag) => tag !== attribute_tag) } :
            { ...prev, [field]: [...prev[field], attribute_tag] })
    }
    const handleSelectInputAttribute = makeAttributeTagHandler("input_attribute_tags")
    const handleSelectOutputAttribute = makeAttributeTagHandler("output_attribute_tags")

    const handleSubmit = () => {
        // split the comma separated PubMed IDs into a list, normalize numbers ("" = not set)
        const payload = {
            ...procedure,
            pubmed_ids: _.compact(_.map(_.split(procedure.pubmed_ids, ","), (id) => _.trim(id))),
            min_output_wells_per_sample: procedure.min_output_wells_per_sample === "" ?
                1 : _.toInteger(procedure.min_output_wells_per_sample),
            max_output_wells_per_sample: procedure.max_output_wells_per_sample === "" ?
                null : _.toInteger(procedure.max_output_wells_per_sample),
        }
        if (payload.max_output_wells_per_sample === null) delete payload.max_output_wells_per_sample
        onSubmit(_.omitBy(payload, (value) => value === ""))
    }

    const handleSelectProtocol = (protocol_tag) => {
        setProcedure((prev) => {
            const tags = prev.protocol_tags.includes(protocol_tag) ?
                prev.protocol_tags.filter((tag) => tag !== protocol_tag) :
                [...prev.protocol_tags, protocol_tag]
            return { ...prev, protocol_tags: tags }
        })
    }

    const canSave = _.isString(procedure.title) && procedure.title.trim().length > 0 &&
        _.isString(procedure.description) && procedure.description.trim().length > 0

    // tabbed navigation in the scheme of the new submission page: one vertical tab bar
    // (with the animated indicator) on the left, the sliding content on the right and the
    // action bar below — one tab per conceptual group of the module definition
    const componentKeys = _.keys(PROCEDURE_TABS)
    const tabDirection = _.isString(tabKey.prev) ?
        _.indexOf(componentKeys, tabKey.current) - _.indexOf(componentKeys, tabKey.prev) : 0

    const tabVariants = {
        enter: (direction) => ({ x: direction > 0 ? 50 : -50 }),
        center: { x: 0, opacity: 1, scale: 1, zIndex: 1, transition: { duration: 0.25 } },
        exit: (direction) => ({ x: direction < 0 ? -50 : 50, opacity: 0, zIndex: 0, transition: { duration: 0.15 } }),
    }

    return <div className="flex flex-column" style={{ gap: "0.5rem" }}>
        <h3>{isEditMode ? "Edit Modular Procedure" : "Insert Modular Procedure"}</h3>
        <div className="flex" style={{ gap: "1rem", alignItems: "stretch", minHeight: "50vh" }}>
            <div style={{ width: "10rem", flexShrink: 0 }}>
                <TabNavigation {...{ componentKeys, componentNames: PROCEDURE_TABS, componentKey: tabKey, setComponentKey: setTabKey }} />
            </div>
            <div className="position--relative div--expand" style={{ zIndex: 2 }}>
                <AnimatePresence>
                    <motion.div
                        custom={tabDirection}
                        variants={tabVariants}
                        initial="enter" animate="center" exit="exit"
                        key={tabKey.current}
                        style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", minHeight : "50vh",
                            overflowY: "auto", paddingRight: "0.25rem" }}>
                        <div className="flex flex-column" style={{ gap: "0.5rem" }}>

                            {tabKey.current === "basics" ? <>
                                <Callout intent="primary" title="Title & Description">
                                    A concise title and a description of how the facility performs this module.
                                    Both are required — the Save button stays disabled until they are filled in.
                                </Callout>
                                <input className="text-input" type="text" placeholder="Title"
                                    value={procedure.title}
                                    onChange={(e) => setProcedure({ ...procedure, title: e.target.value })} />
                                <textarea className="text-input padding--medium" style={{ width: "100%", height: "180px" }}
                                    placeholder="Describe the modular procedure (e.g. how the facility performs it)."
                                    value={procedure.description}
                                    onChange={(e) => setProcedure({ ...procedure, description: e.target.value })} />
                                {!canSave ? <div className="font-size--small" style={{ color: "#c87619" }}>
                                    Title and description are required before saving.
                                </div> : null}
                            </> : null}

                            {tabKey.current === "condition_applications" ? <>
                                <Callout intent="primary" title="Condition Applications">
                                    The condition applications (reused by tag) this modular procedure applies with —
                                    they are transferred to the submissions when an execution succeeds. Tags already
                                    linked to this procedure are shown resolved (attribute → trait → value) with a
                                    remove button each.
                                </Callout>
                                <ConditionApplicationInput
                                    selected_ca_tags={procedure.condition_application_tags}
                                    onSelect={handleSelectConditionApplication}
                                    samples_only={false}
                                    placeholder="Select condition applications" />
                                {procedure.condition_application_tags.length > 0 ?
                                    <div className="flex flex-column" style={{ gap: "0.15rem", margin: "0.25rem 0" }}>
                                        {procedure.condition_application_tags.map((ca_tag) =>
                                            <div key={ca_tag} className="flex center-items justify-between"
                                                style={{ gap: "0.5rem", borderBottom: "1px solid #eee", padding: "0.15rem 0" }}>
                                                <ConditionApplicationsView tag={ca_tag} show_attribute={true} />
                                                <TinyXButton
                                                    title="Unlink this condition application from the procedure"
                                                    onClick={() => handleSelectConditionApplication(ca_tag)} />
                                            </div>)}
                                    </div> : null}
                                <Callout intent="primary" title="Define new condition applications">
                                    Alternatively define condition applications newly as hierarchical attribute/trait trees (like when
                                    inserting a submission) — e.g. attribute <em>Liquid Handler</em> → trait <em>Hamilton</em>, even if
                                    that combination was never used before.
                                </Callout>
                                <AttributesInput
                                    handleTraitSelection={handleTraitSelectionHierarchy}
                                    min_state={60}
                                    checkMandatoryAttributes={false}
                                    selected_traits={procedure.condition_application_trees}
                                    placeHolderText="Search attribute (liquid handler, instrument, ...)" />
                                <DatasetAttributeView
                                    getSelectionByPath={getSelectionByPath}
                                    submission_tag={referenceID}
                                    attributeTraits={procedure.condition_application_trees}
                                    onChildrenSelection={handleTraitSelectionHierarchy}
                                    handleTraitRemove={handleTraitRemove}
                                    checkAttributeRequiredTraits={checkAttributeRequiredTraits} />
                            </> : null}

                            {tabKey.current === "protocols" ? <>
                                <Callout intent="primary" title="Linked Protocols">
                                    Select the protocols that form the basis of this modular procedure.
                                </Callout>
                                <input className="text-input padding--tiny margin--tiny" type="text" placeholder="Search protocols..."
                                    value={protocolSearchString}
                                    onChange={(e) => setProtocolSearchString(e.target.value)}
                                    style={{ width: "100%" }} />
                                <div style={{ height: "35vh", overflowY: "scroll" }}>
                                    {protocol_tags?.map((protocol_tag) =>
                                        <div key={protocol_tag} style={{
                                            border: procedure.protocol_tags.includes(protocol_tag) ? "2px solid #48aff0" : "none",
                                            borderRadius: "4px", marginBottom: "0.25rem"
                                        }}>
                                            <ProtocolMinimalItem protocol_tag={protocol_tag}
                                                onClick={() => handleSelectProtocol(protocol_tag)} />
                                        </div>)}
                                </div>
                            </> : null}

                            {tabKey.current === "plates_attributes" ? <>
                                <Callout intent="primary" title="Plate Setup">
                                    Define the plate layout of the input and output plates this procedure requires (e.g. 8x12 = 96 well
                                    plate, or a PCR strip). Executions are rejected if the selected plates do not match.
                                </Callout>
                                <div className="flex" style={{ gap: "1rem", flexWrap: "wrap" }}>
                                    <label>
                                        <div className="font-size--small">Input plate format</div>
                                        <select className="text-input" value={procedure.input_plate_format}
                                            onChange={(e) => setProcedure({ ...procedure, input_plate_format: e.target.value })}>
                                            <option value="">Any format</option>
                                            {formatTraits.map((trait) =>
                                                <option key={trait.tag} value={trait.text}>{trait.text}</option>)}
                                        </select>
                                    </label>
                                    <label>
                                        <div className="font-size--small">Input plate type</div>
                                        <select className="text-input" value={procedure.input_plate_type}
                                            onChange={(e) => setProcedure({ ...procedure, input_plate_type: e.target.value })}>
                                            <option value="">Any type</option>
                                            {typeTraits.map((trait) =>
                                                <option key={trait.tag} value={trait.text}>{trait.text}</option>)}
                                        </select>
                                    </label>
                                    <label>
                                        <div className="font-size--small">Output plate format</div>
                                        <select className="text-input" value={procedure.output_plate_format}
                                            onChange={(e) => setProcedure({ ...procedure, output_plate_format: e.target.value })}>
                                            <option value="">Any format</option>
                                            {formatTraits.map((trait) =>
                                                <option key={trait.tag} value={trait.text}>{trait.text}</option>)}
                                        </select>
                                    </label>
                                    <label>
                                        <div className="font-size--small">Output plate type</div>
                                        <select className="text-input" value={procedure.output_plate_type}
                                            onChange={(e) => setProcedure({ ...procedure, output_plate_type: e.target.value })}>
                                            <option value="">Any type</option>
                                            {typeTraits.map((trait) =>
                                                <option key={trait.tag} value={trait.text}>{trait.text}</option>)}
                                        </select>
                                    </label>
                                </div>
                                <Callout intent="primary" title="Well Attributes">
                                    Declare the per-well attributes of this procedure: input attributes are filled in per input well
                                    before the execution (e.g. protein concentration before harmonization). Output attributes are the
                                    results of the module: their values usually can only be read out after the run succeeded — they
                                    are recorded on the execution's output wells later (also from the executions overview).
                                </Callout>
                                <div className="flex" style={{ gap: "1rem", flexWrap: "wrap" }}>
                                    <div>
                                        <div className="font-size--small">Input attributes (allow input)</div>
                                        <AttributeInput text="Add input attribute" allow_input={true} onItemSelect={handleSelectInputAttribute} />
                                        <div className="flex" style={{ gap: "0.25rem", flexWrap: "wrap", marginTop: "0.25rem" }}>
                                            {procedure.input_attribute_tags.map((tag) =>
                                                <button key={tag} className="basic-button basic-button--small"
                                                    onClick={() => handleSelectInputAttribute(tag)}>{tag} ✕</button>)}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="font-size--small">Result attributes (recorded after a successful run)</div>
                                        <AttributeInput text="Add result attribute" allow_input={true} onItemSelect={handleSelectOutputAttribute} />
                                        <div className="flex" style={{ gap: "0.25rem", flexWrap: "wrap", marginTop: "0.25rem" }}>
                                            {procedure.output_attribute_tags.map((tag) =>
                                                <button key={tag} className="basic-button basic-button--small"
                                                    onClick={() => handleSelectOutputAttribute(tag)}>{tag} ✕</button>)}
                                        </div>
                                    </div>
                                </div>
                            </> : null}

                            {tabKey.current === "states_references" ? <>
                                <Callout intent="primary" title="Required State (optional)">
                                    If set, executions of this procedure only consider submissions in this state: the submission search on the
                                    execution setup page only offers submissions in the selected state (e.g. SUBMITTED for submissions in state 0).
                                </Callout>
                                <select className="text-input" value={procedure.required_submission_state}
                                    onChange={(e) => setProcedure({ ...procedure, required_submission_state: e.target.value })}>
                                    <option value="">Any submission state</option>
                                    {Object.keys(SUBMISSION_STATES).map((state) => <option key={state} value={state}>{state} ({SUBMISSION_STATES[state]})</option>)}
                                </select>
                                <Callout intent="primary" title="Success State (optional)">
                                    If set, confirming an execution of this procedure as successful automatically changes the state of
                                    the linked submissions (e.g. to Processed) and they adopt the condition applications of this module.
                                </Callout>
                                <select className="text-input" value={procedure.success_submission_state}
                                    onChange={(e) => setProcedure({ ...procedure, success_submission_state: e.target.value })}>
                                    <option value="">Do not change the submission state</option>
                                    {SUBMISSION_STATE_OPTIONS.map((state) => <option key={state} value={state}>{state}</option>)}
                                </select>
                                <Callout intent="primary" title="Required Sample State (optional)">
                                    If set, executions of this procedure only accept samples that are currently in this
                                    processing state (e.g. LYSED). The processing states of the samples are set by the
                                    curators on the samples tab of the submission; samples in another state cannot be
                                    placed into a run of this module.
                                </Callout>
                                <select className="text-input" value={procedure.required_sample_state}
                                    onChange={(e) => setProcedure({ ...procedure, required_sample_state: e.target.value })}>
                                    <option value="">Any sample processing state</option>
                                    {sampleStateNames.map((state) => <option key={state} value={state}>{state}</option>)}
                                </select>
                                <Callout intent="primary" title="Success Sample State (optional)">
                                    If set, confirming an execution of this procedure as successful automatically sets
                                    the processing state of the processed samples (e.g. to DIGESTED).
                                </Callout>
                                <select className="text-input" value={procedure.success_sample_state}
                                    onChange={(e) => setProcedure({ ...procedure, success_sample_state: e.target.value })}>
                                    <option value="">Do not change the sample processing state</option>
                                    {sampleStateNames.map((state) => <option key={state} value={state}>{state}</option>)}
                                </select>
                                <Callout intent="primary" title="Publication references (optional)">
                                    PubMed IDs of the publications this module is based on (comma separated, e.g. 12345678, 87654321).
                                    They are part of the content that becomes immutable with the content hash on publishing.
                                </Callout>
                                <input className="text-input" type="text" placeholder="PubMed IDs, comma separated"
                                    value={procedure.pubmed_ids}
                                    onChange={(e) => setProcedure({ ...procedure, pubmed_ids: e.target.value })} />
                                <Callout intent="primary" title="Sample numbers: mirroring or duplication? (optional)">
                                    How an execution of this module may treat the sample numbers: leave empty for no constraint.
                                    Min = max = 1 means the module mirrors the samples (one output well per sample);
                                    min = max = N describes an N-fold duplication like an N-fraction fractionation;
                                    a range allows anything between min and max output wells per sample.
                                </Callout>
                                <div className="flex center-items" style={{ gap: "0.5rem" }}>
                                    <span className="font-size--small">Output wells per sample:</span>
                                    <input className="text-input" type="number" min={1} placeholder="min" style={{ width: "5rem" }}
                                        value={procedure.min_output_wells_per_sample}
                                        onChange={(e) => setProcedure({ ...procedure, min_output_wells_per_sample: e.target.value })} />
                                    <span className="font-size--small">to</span>
                                    <input className="text-input" type="number" min={1} placeholder="max (empty = unbounded)" style={{ width: "10rem" }}
                                        value={procedure.max_output_wells_per_sample}
                                        onChange={(e) => setProcedure({ ...procedure, max_output_wells_per_sample: e.target.value })} />
                                </div>
                            </> : null}

                        </div>
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
        {isError ? <div><APIAxiosError error={error} /></div> : null}
        <div className="flex center-items justify-end" style={{ gap: "1rem", marginTop: "0.5rem" }}>
            {!canSave ? <span className="font-size--smallest" style={{ color: "#888", marginRight: "auto" }}>
                Title and description are required.
            </span> : null}
            <button disabled={isPending || !canSave} className="basic-button basic-button--highlighted"
                title={canSave ? "" : "Title and description are required before saving."}
                onClick={handleSubmit}>{isPending ? "Saving..." : "Save"}</button>
            <button disabled={isPending} className="basic-button"
                onClick={() => setProcedure(INIT_PROCEDURE)}>Reset</button>
            <button disabled={isPending} className="basic-button" onClick={onCancel}>Cancel</button>
        </div>
    </div>
}
