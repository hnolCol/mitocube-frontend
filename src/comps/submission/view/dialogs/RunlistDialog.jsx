import { Button, Callout, Code, Collapse, Dialog, DialogBody, DialogFooter, HTMLSelect, Menu, MenuItem, Popover, Switch, Tag } from "@blueprintjs/core";
import { useState, useMemo } from "react";
import { api } from "@/api";
import _ from "lodash"
import NumericValueInput from "../../../core/input/Numeric";
import APIError from "../../../core/error/APIerror";
import Loading from "../../../core/base/loading";
import { Combobox } from "../../../core/input/Combobox";
import { WellPlates, WellPlate } from "../../../core/plate/wellplate"
import { getRandomID } from "../../../../services/random";
import { objectToKeyValueString, arrayObjectsToString, downloadTxtFile } from "../../../../services/downloads/txt";
import { RemoveButton } from "@/comps/core/base/buttons/RemoveButton";
import { PlateCreateDialog } from "@/comps/admin/plates/PlateCreateDialog";
/**
 * 
 * @param {import("../../../../types/submissions").Submission} submission 
 * @param {String} aggregate_on The name of the sample attribute that is used to aggregate the samples on 
 * @param {Number} n_fractions the number of fractions 
 * @returns {Number} The number of runs.
 */
function getNumberOfSamples(submission, aggregate_on = undefined, n_fractions = 1) {
    const samplesAttributesToAggregate= _.has(aggregate_on,"tag") ? _.filter(_.keys(submission.samples_attributes), sampleAttr => sampleAttr === aggregate_on.tag) : []
    const numberAggregatedSamples = samplesAttributesToAggregate.length > 0 ? _.values(submission.samples_attributes[aggregate_on.tag]).length : 0
    if (samplesAttributesToAggregate.length === 0 && n_fractions === 1) return submission.n_samples
    if (samplesAttributesToAggregate.length === 0) return submission.n_samples * n_fractions
    return numberAggregatedSamples * n_fractions
}


const initplateLabel = getRandomID(5)
const init_runprops = {n_fractions : "", fractionate : false, aggregate_on : undefined, rows_first : true, scramble : true, scramble_across_plates : false, plate_format : {rows : 8, columns : 12}}
const init_instrument_combo = () => ({ type: null, instrument: null })

/**
 * @description One (instrument type -> instrument) combination a runlist is measured with.
 * Each row picks the instrument type (e.g. mass spectrometer, LC system) and then the specific
 * instrument. Types already used in another row are not selectable, so each combination is unique.
 */
function InstrumentComboRow({ combo, takenTypeTags = [], onChange, onRemove }) {
    const { data: allTypes } = api.instruments.core.useGetInstrumentTypes()
    const instrument_types = (allTypes || []).filter(t => !takenTypeTags.includes(t.tag) || t.tag === combo.type?.tag)
    const { data: instruments } = api.instruments.core.useGetInstrumentsByType(
        { tag: combo.type?.tag },
        { enabled: !!combo.type?.tag }
    )
    return (
        <div className="flex center-items gap--small" style={{ marginBottom: "0.35rem" }}>
            <Combobox
                items={instrument_types}
                placeholder="Select instrument type..."
                textKey="text"
                matchTargetWidth={false}
                onChange={(item) => onChange({ type: item, instrument: null })}
                value={combo.type?.text || null}
            />
            {combo.type ? (
                <Combobox
                    items={instruments || []}
                    placeholder="Select instrument..."
                    textKey="text"
                    matchTargetWidth={false}
                    onChange={(item) => onChange({ type: combo.type, instrument: item })}
                    value={combo.instrument?.text || null}
                />
            ) : null}
            <RemoveButton onRemove={onRemove} />
        </div>
    )
}
const initSelectedWells = { isMouseDown: false, selected: [], lastClicked: undefined, fromRectangleSelection: false, rectangleSelectionStarted: undefined, currentRectangleSelection: [] }
const initPlates = {
    activePlateLabel: initplateLabel,
    labels: [initplateLabel],
    plateDimensions: {
        [initplateLabel]: { rows: 8, columns: 12 }
    },
    selectedWells: {
        [initplateLabel]: initSelectedWells
    },
    plateTags: {}   // plateLabel -> tag of the physical plate in the database
}
/**
 * 
 * @param {Object} props
 * @param {import("../../../../types/submissions").Submission} props.submission
 * @param {Boolean} props.isOpen If the dialog is open. 
 * @param {Function} props.onClose Function that handles a close event. 
 * @returns 
 */
export function RunlistCreatorDialog({ isOpen, submission, onClose }) {

    const { mutate: submitRunlistProps,
        data : runlist,
        isLoading: runlistSubmitIsLoading,
        isFetching: runlistSubmitIsFetching,
        isError: runlistSubmitIsError,
        error: runlistSubmitError,
        isSuccess: runlistSubmitIsSuccess, reset } = api.submissions.runlist.usePostRunlist()
    
    
    const [runlistProps, setRunlistProps] = useState(init_runprops)
    const [plates, setPlates] = useState(initPlates)
    const sampleAttributeTags = _.keys(submission.samples_attributes)
    const attributeQueries = api.attributes.queryAttributes.useGetAttributes(
        { tags: sampleAttributeTags }, { enabled: sampleAttributeTags.length > 0 }
    )
    const sampleAttributeNames = sampleAttributeTags.map((sampleAttrTag, idx) => {
        const attribute = attributeQueries[idx]?.data
        const valueTexts = _.keys(submission.samples_attributes[sampleAttrTag])
            .map(attrValueTag => submission.attribute_values_by_tag?.[attrValueTag]?.text ?? attrValueTag)
        return {
            text: attribute?.text ?? sampleAttrTag,
            tag: sampleAttrTag,
            description: _.join(valueTexts, ", ")
        }
    })
    const runlistLoading = runlistSubmitIsLoading || runlistSubmitIsFetching

    const [instrumentCombos, setInstrumentCombos] = useState([init_instrument_combo()])
    const [createPlateOpen, setCreatePlateOpen] = useState(false)
    const [showFractionation, setShowFractionation] = useState(false)
    const [showPooling, setShowPooling] = useState(false)

    // QC runs: the selected QC standards are cycled in order across the QC runs, which are placed
    // around the sample runs in measurement order (beginning, end, and — with qcInterval > 0 and
    // more sample runs than the interval — one after every qcInterval sample runs). Each QC run
    // occupies one free well and is named YYYYMMDD_<prefix of the standard>_<index>_<run_tag>.
    // On the plate the QC runs are clustered together in the last free wells in fill order (last
    // row / last column) — the surrounding happens in the runlist measurement order, which may be
    // scrambled, not by plate position. The number of QC runs is limited by the free wells
    // (intermediates are dropped first).
    const [qcStandardTags, setQCStandardTags] = useState([])
    const [qcStandardToAdd, setQCStandardToAdd] = useState("")
    const [qcInterval, setQCInterval] = useState(20)
    const { data: qcStandards } = api.performance.qcStandards.useGetQCStandards({}, { enabled: isOpen })

    // physical plates from the database
    const { data: dbPlates, refetch: refetchPlates } = api.plates.plates.useGetPlates({ enabled: isOpen })
    const activePlateTag = plates.plateTags?.[plates.activePlateLabel]
    const activePlate = (dbPlates || []).find(p => p.tag === activePlateTag)
    const { data: occupiedWells } = api.plates.plates.useGetPlateOccupied({ tag: activePlateTag }, { enabled: isOpen && !!activePlateTag })

    // occupied wells of the active plate as position integers (same encoding as WellPlate: row * max(rows, columns) + column)
    const occupiedPositions = useMemo(() => {
        if (!activePlateTag || !occupiedWells) return []
        const { rows, columns } = plates.plateDimensions[plates.activePlateLabel]
        const maxDimension = Math.max(rows, columns)
        return occupiedWells.map(w => w.row_index * maxDimension + w.column_index)
    }, [occupiedWells, activePlateTag, plates.activePlateLabel, plates.plateDimensions])

    // wraps setPlates so that used wells on the active plate can never be selected
    const setPlatesWithoutOccupied = (updater) => {
        setPlates(prev => {
            const next = typeof updater === "function" ? updater(prev) : updater
            if (occupiedPositions.length === 0) return next
            const label = next.activePlateLabel
            const wells = next.selectedWells?.[label]
            if (!wells) return next
            return {
                ...next,
                selectedWells: {
                    ...next.selectedWells,
                    [label]: { ...wells, selected: wells.selected.filter(p => !occupiedPositions.includes(p)) }
                }
            }
        })
    }

    // updates the well selection of the selected plate, used wells can never be selected
    const setSelectedWellsForPlate = (plateLabel, updatedSelectedWells) => {
        setPlates(prev => ({
            ...prev,
            selectedWells: {
                ...prev.selectedWells,
                [plateLabel]: {
                    ...updatedSelectedWells,
                    selected: updatedSelectedWells.selected.filter(p => !occupiedPositions.includes(p))
                }
            }
        }))
    }

    // removes the plate assignment of a tab
    const unassignPlate = (plateLabel) => {
        setPlates(prev => ({
            ...prev,
            selectedWells: { ...prev.selectedWells, [plateLabel]: initSelectedWells },
            plateTags: { ...prev.plateTags, [plateLabel]: undefined }
        }))
    }

    // adds a new plate tab and makes it active
    const addPlateTab = () => {
        const plateLabel = getRandomID(5)
        setPlates(prev => ({
            ...prev,
            activePlateLabel: plateLabel,
            labels: [...prev.labels, plateLabel],
            plateDimensions: { ...prev.plateDimensions, [plateLabel]: { rows: 8, columns: 12 } },
            selectedWells: { ...prev.selectedWells, [plateLabel]: initSelectedWells }
        }))
    }

    // puts a newly created plate into the active tab if it has no plate yet, otherwise into a new tab
    const addPlateWithPlate = (plate) => {
        setPlates(prev => {
            const activeIsEmpty = !prev.plateTags?.[prev.activePlateLabel]
            const plateLabel = activeIsEmpty ? prev.activePlateLabel : getRandomID(5)
            return {
                ...prev,
                activePlateLabel: plateLabel,
                labels: activeIsEmpty ? prev.labels : [...prev.labels, plateLabel],
                plateDimensions: { ...prev.plateDimensions, [plateLabel]: { rows: plate.rows, columns: plate.columns } },
                selectedWells: { ...prev.selectedWells, [plateLabel]: initSelectedWells },
                plateTags: { ...prev.plateTags, [plateLabel]: plate.tag }
            }
        })
    }

    // removes a plate tab (✕ above the wells). The last remaining tab is only cleared.
    const removePlateTab = (plateLabel) => {
        if (plates.labels.length <= 1) {
            unassignPlate(plateLabel)
            return
        }
        setPlates(prev => {
            const labels = prev.labels.filter(label => label !== plateLabel)
            return {
                ...prev,
                activePlateLabel: prev.activePlateLabel === plateLabel ? labels[0] : prev.activePlateLabel,
                labels,
                plateDimensions: _.omit(prev.plateDimensions, plateLabel),
                selectedWells: _.omit(prev.selectedWells, plateLabel),
                plateTags: _.omit(prev.plateTags, plateLabel)
            }
        })
    }

    const plateItems = (dbPlates || []).map(p => ({
        ...p,
        text: p.name,
        description: `${p.rows * p.columns} wells${p.location ? ` • ${p.location}` : ""}`
    }))

    // menu with the plates that can be picked for a tab
    const plateMenu = (label, freePlates) => (
        <Menu>
            {freePlates.length === 0 && <MenuItem disabled text="No plates available" />}
            {freePlates.map(p => (
                <MenuItem key={p.tag} text={p.text} label={p.description}
                    onClick={() => { setPlates(prev => ({ ...prev, activePlateLabel: label })); assignPlate(p) }} />
            ))}
        </Menu>
    )

    const totalWellsSelected = _.sum(_.values(plates.selectedWells).map(selWells => selWells.selected.length))
    const sampleRunsNeeded = getNumberOfSamples(
        submission,
        runlistProps.aggregate_on,
        runlistProps.fractionate ? runlistProps.n_fractions : 1
    )
    // QC runs are placed around the sample runs (beginning, end, every qcInterval sample runs)
    // and are limited by the free wells: intermediates are dropped first, then the end QC run
    const qcIntervalValue = Math.max(0, _.toInteger(qcInterval) || 0)
    const qcRunsDesired = qcStandardTags.length > 0
        ? 2 + (qcIntervalValue > 0 && sampleRunsNeeded > qcIntervalValue
            ? Math.floor((sampleRunsNeeded - 1) / qcIntervalValue) : 0)
        : 0
    const qcRunsPlacing = Math.min(qcRunsDesired, Math.max(0, totalWellsSelected - sampleRunsNeeded))
    const wellsNeeded = sampleRunsNeeded
    
    const allPlatesAssigned = plates.labels.every(label => !!plates.plateTags?.[label])

    const allInstrumentsSelected = instrumentCombos.length > 0 && instrumentCombos.every(c => !!c.instrument)

    const isFormValid =
        allInstrumentsSelected &&
        (!runlistProps.fractionate || (_.toInteger(runlistProps.n_fractions) > 0)) &&
        totalWellsSelected >= wellsNeeded &&
        totalWellsSelected > 0 &&
        allPlatesAssigned
    
    const handleItemChange = (key, value) => {
        setRunlistProps(prevValues => {return {...prevValues, [key] : value}})
    }


    /**
     * @description Assigns a physical plate from the database to the active plate tab.
     * The grid takes the format of the plate and the well selection is reset.
     * @param {Object} plate The plate (from the database).
     */
    const assignPlate = (plate) => {
        if (!plate) return
        setPlates(prev => ({
            ...prev,
            plateDimensions: { ...prev.plateDimensions, [prev.activePlateLabel]: { rows: plate.rows, columns: plate.columns } },
            selectedWells: { ...prev.selectedWells, [prev.activePlateLabel]: initSelectedWells },
            plateTags: { ...prev.plateTags, [prev.activePlateLabel]: plate.tag }
        }))
    }
    /**
     * 
     * @param {MouseEvent} e Event on close.  
     */
    const handleClose = (e) => {
        resetDialog()
        onClose(e)
    }
    /**
     * @description Resets the dialog window including the plate and aggregate/pooling and well 
     * plate design properties. 
     */
    const resetDialog = () => {
        reset()
        setRunlistProps(init_runprops)
        setPlates(initPlates)
        setInstrumentCombos([init_instrument_combo()])
        setQCStandardTags([])
        setQCStandardToAdd("")
        setQCInterval(20)
    }

    const handleSubmit = () => {
        //handle sample attribute submit 

        //create plate boolean array which is expected by the API
        const freePlatePositions = plates.labels.map(plateLabel => {
            const { rows: plateRows, columns: plateColumns } = plates.plateDimensions[plateLabel]
            //the selected wells are defined as an integer and hold information about the row and the column 
            const maxDimension = Math.max(plateColumns, plateRows)
            let booleanArray = _.range(plateRows).map(plateRow => _.range(plateColumns).map(plateColumn => false))
            plates.selectedWells[plateLabel].selected.map(positionInteger => {
                //calculate the row and column from the position integer 
                const wellPosition = { row: _.toInteger(positionInteger / maxDimension), column: positionInteger % maxDimension }
                booleanArray[wellPosition.row][wellPosition.column] = true
            })
            return booleanArray
            
        })
        /**
         * @param {Object} runlist_props The runlist props send to the API backend.
         * @param {Boolean} runlist_props.rows_first If rows should be filled first when assigning runs to wells. 
         * @param {String} runlist_props.aggregate_on The string of the samples attributes that is indicating the pooling/aggregation
         * @param {Boolean} runlist_props.fractionate If samples are going to be fractionated.
         * @param {Number} runlist_props.n_fractions The number of fractions. 
         */
        const runlist_props = {
            rows_first: runlistProps.rows_first,
            aggregate_on: _.has(runlistProps,"aggregate_on.tag") ? runlistProps.aggregate_on.tag : undefined,
            fractionate : runlistProps.fractionate,
            scramble: runlistProps.scramble,
            scramble_across_plates: runlistProps.scramble_across_plates,
            n_fractions: runlistProps.n_fractions === "" || !runlistProps.fractionate ? undefined : _.toInteger(runlistProps.n_fractions),
            free_plate_positions: freePlatePositions,
            instrument_tags: instrumentCombos.map(c => c.instrument?.tag).filter(tag => !!tag),
            plate_tags: plates.labels.map(label => plates.plateTags[label]),
            qc_standard_tags: qcStandardTags,
            qc_interval: qcStandardTags.length > 0 ? qcIntervalValue : undefined
        }
        
        submitRunlistProps({ tag: submission.tag, runlist_props })
    }
    /**
     * @description Exports the runlist to a tab-delimited txt-file. 
     */    
    const exportRunlistToTxtFile = () => {
        const { instruments, ...info } = runlist
        // the runlist can have multiple instruments, export their tags as a readable list in the download
        const infoString = objectToKeyValueString({
            obj: { ...info, "instruments": (instruments || []).map(i => i.tag).filter(Boolean).join(", ") },
            ignoreKeys: ["runs"]
        })
        let runString = arrayObjectsToString({ array: runlist.runs, ignoreKeys: ["measured_at"] })
        //finally download the data
        downloadTxtFile(`${infoString}\n\n\n${runString}`, `${submission.tag}-${runlist.tag}-${runlist.n_runs}-runs.txt`)
        
    }


    return (
        <Dialog style={{ minWidth: "min(920px,95vw)", height: "80vh"}} {...{ isOpen }} title={`Runlist : ${submission.title} (${submission.label})`} onClose={handleClose}>
            {runlistSubmitIsSuccess ? <DialogBody>
                <h3>Runlist Created.</h3>
                <p>Success. The runlist has been created. You can create additional runlists for this submission
                    later, for example if the same samples are measured with a different setup  each one is kept
                    separately and can be downloaded or deleted independently.
                    <button className="basic-button--small" onClick={() => exportRunlistToTxtFile()}>Download</button>
                </p></DialogBody> : runlistLoading ? <Loading /> : runlistSubmitIsError ? <div><APIError error={runlistSubmitError} /></div> :
                <DialogBody><div className="padding--medium">
                    <p>Specify below how to create the run list. Note, that <strong>run and sample are not interchangeable.</strong>. Imagine the sample are fractionated, then there will be multiple <strong>runs</strong> for a single <strong>sample</strong>.
                        Another example, if samples are pooled (<strong>aggregated</strong>), the number of runs is smaller than the number of samples. For this, a sample attribute must be defined that can 
                        be used to indicate pooling (see below for more information).
                    </p>
                    <h3
                        style={{ cursor: "pointer", userSelect: "none", display: "flex", alignItems: "center", gap: "0.35rem" }}
                        onClick={() => setShowPooling(prev => !prev)}
                    >
                        <span style={{ fontSize: "0.75rem", color: "#5c7080" }}>{showPooling ? "\u25BE" : "\u25B8"}</span>
                        Sample pooling/aggregation
                        {runlistProps.aggregate_on
                            ? <Tag minimal intent="primary" style={{ marginLeft: "0.25rem" }}>
                                pooled on {_.get(runlistProps, "aggregate_on.text")}
                              </Tag>
                            : null}
                    </h3>
                    <Collapse isOpen={showPooling}>
                    <div className="flex center-items">
                        <div style={{minWidth: "min(200px,20vw)"}}>
                            <div className="flex center-items">
                            <Combobox
                                items={sampleAttributeNames}
                                placeholder="Aggregate samples on..."
                                    callbackKey={"aggregate_on"}
                                textKey="text"
                                labelKey={"description"}
                                matchTargetWidth={false}
                                onChange={(key, item) => handleItemChange(key, item)}
                                value={_.isObject(runlistProps.aggregate_on) ? runlistProps.aggregate_on.text : null} />
                                {runlistProps.aggregate_on && (
                                    <RemoveButton 
                                        onRemove={() => handleItemChange("aggregate_on", undefined)}
                                        style={{ marginLeft: "0.5rem" }}
                                    />
                                )}
                            </div>
                        </div>
                        <div style={{ maxWidth: "min(600px,70vw)", marginLeft: "2rem" }}>
                        <Callout className="">
                            <p>If samples are pooled prior to measurement, you will have to select a samples attribute that is used to aggregate the sample list.
                            As an example, if you used TMT-12plex quantification for 24 samples. This results in 2 pooled runs that contain each 12 samples.
                            Hence, you have to have a samples attributes called for example "TMT-Batch" to assign the samples that will be in the same TMT batch.
                            </p>
                        </Callout>
                    </div>
                    
                    
                    </div>
                    </Collapse>

                    <h3
                        style={{ cursor: "pointer", userSelect: "none", display: "flex", alignItems: "center", gap: "0.35rem" }}
                        onClick={() => setShowFractionation(prev => !prev)}
                    >
                        <span style={{ fontSize: "0.75rem", color: "#5c7080" }}>{showFractionation ? "\u25BE" : "\u25B8"}</span>
                        Fractionation
                        {runlistProps.fractionate
                            ? <Tag minimal intent="primary" style={{ marginLeft: "0.25rem" }}>
                                on{runlistProps.n_fractions !== "" && _.toInteger(runlistProps.n_fractions) > 0 ? ` \u00b7 ${runlistProps.n_fractions} fraction${_.toInteger(runlistProps.n_fractions) > 1 ? "s" : ""}` : ""}
                              </Tag>
                            : null}
                    </h3>
                    <Collapse isOpen={showFractionation}>
                    <div className="flex center-items">
                        <div style={{ minWidth: "min(200px,20vw)" }}>
                        <div>
                        <Switch label="Fractionate"
                            checked={runlistProps.fractionate}
                            onChange={(e) => setRunlistProps(prevValues => {
                                return {
                                    ...prevValues,
                                    "fractionate": !prevValues.fractionate
                                }
                            })} />
                            {runlistProps.fractionate ? <NumericValueInput 
                                callbackKey={"n_fractions"}
                                    minValue={0}
                                    placeholder="Number of fractions.."
                                value={runlistProps.n_fractions}
                                onChange={handleItemChange} /> : null}
                            </div>
                        </div>
                        <div style={{ maxWidth: "min(600px,70vw)", marginLeft: "2rem" }}>
                        <Callout>
                            <p>If your sample is fractionated either by offline methods (high-pH, gel-based) or online methods (CV-FAIMS, GPF)
                            turn fractionation on and provide the number of fractions. The run name will be of format <Code>{`<date:YYYYMMDD>_${submission.label}_<index>_<sample_tag>_<initials>_<run_tag>_FR`}</Code>.</p>
                        </Callout>
                        </div>
                    </div>
                    </Collapse>
                    <hr />
                    <h3>Instruments</h3>
                    <div className="flex center-items">
                        <div className="flex flex-column" style={{ minWidth: "min(280px,30vw)" }}>
                            {instrumentCombos.map((combo, idx) => (
                                <InstrumentComboRow
                                    key={idx}
                                    combo={combo}
                                    takenTypeTags={instrumentCombos.filter((_, i) => i !== idx).map(c => c.type?.tag).filter(Boolean)}
                                    onChange={(value) => setInstrumentCombos(prev => prev.map((c, i) => i === idx ? value : c))}
                                    onRemove={() => setInstrumentCombos(prev => prev.filter((_, i) => i !== idx))}
                                />
                            ))}
                            <Button
                                small
                                icon="plus"
                                text="Add instrument"
                                onClick={() => setInstrumentCombos(prev => [...prev, init_instrument_combo()])}
                                disabled={instrumentCombos.some(c => !c.type)}
                            />
                        </div>
                        <div style={{ maxWidth: "min(600px,70vw)", marginLeft: "2rem" }}>
                            <Callout>
                                <p>Select the instrument(s) that will measure this runlist. First pick the instrument type (e.g. mass spectrometer, LC system), then the specific instrument. Add another combination to record e.g. the LC system coupled to the mass spectrometer.</p>
                            </Callout>
                        </div>
                    </div>
                    <hr />
                    <h3>QC runs</h3>
                    <div className="flex center-items">
                        <div className="flex flex-column" style={{ minWidth: "min(280px,30vw)" }}>
                            <div className="flex center-items" style={{ gap: "0.5rem" }}>
                                <HTMLSelect
                                    value={qcStandardToAdd}
                                    onChange={(e) => setQCStandardToAdd(e.target.value)}
                                    options={[
                                        { value: "", label: "Select a QC standard..." },
                                        ...(_.isArray(qcStandards) ? qcStandards : []).map(std => ({
                                            value: std.tag,
                                            label: `${std.name} (${std.vendor})${std.prefix ? ` - ${std.prefix}` : ""}`
                                        }))
                                    ]}
                                />
                                <Button small icon="plus" text="Add standard"
                                    disabled={!qcStandardToAdd || qcStandardTags.includes(qcStandardToAdd)}
                                    title={qcStandardTags.includes(qcStandardToAdd) ? "Standard already added" : "Add the standard to the QC rotation"}
                                    onClick={() => {
                                        setQCStandardTags(prev => [...prev, qcStandardToAdd])
                                        setQCStandardToAdd("")
                                    }} />
                            </div>
                            <div className="flex center-items margin-top--small" style={{ gap: "0.5rem" }}>
                                <span className="font-size--smallest">Intermediate QC every</span>
                                <NumericValueInput
                                    callbackKey={"qcInterval"}
                                    minValue={0}
                                    placeholder="Interval (0 = off)"
                                    value={_.toString(qcInterval)}
                                    onChange={(key, value) => setQCInterval(value === "" ? 0 : Math.max(0, _.toInteger(value) || 0))}
                                />
                                <span className="font-size--smallest">sample runs (0 = only beginning + end)</span>
                            </div>
                            {qcStandardTags.length > 0 ? (
                                <div className="flex flex-column margin-top--small" style={{ gap: "0.25rem" }}>
                                    {qcStandardTags.map((tag, idx) => {
                                        const std = (_.isArray(qcStandards) ? qcStandards : []).find(s => s.tag === tag)
                                        return (
                                            <div key={idx} className="flex center-items" style={{ gap: "0.35rem" }}>
                                                <Tag minimal intent="primary">
                                                    {idx + 1}. {std?.prefix || "QC"}{std ? ` - ${std.name}` : ""}
                                                </Tag>
                                                <Button small minimal icon="cross" title="Remove QC run"
                                                    onClick={() => setQCStandardTags(prev => prev.filter((_, i) => i !== idx))} />
                                            </div>
                                        )
                                    })}
                                </div>
                            ) : null}
                        </div>
                        <div style={{ maxWidth: "min(600px,70vw)", marginLeft: "2rem" }}>
                            <Callout>
                                <p>Add one or multiple QC standards: they are cycled in order across the QC runs, which are placed
                                <strong> around the sample runs</strong> — one QC run at the beginning, one at the end and, with an interval &gt; 0,
                                one after every <em>interval</em> sample runs (if there are more sample runs than the interval).
                                Each QC run occupies one free well (selected below); if the free wells do not suffice, intermediate
                                QC runs are dropped first, then the end QC run. On the plate all QC runs are clustered together in
                                the <strong>last free wells</strong> of the selection (last row when filling rows first, last column
                                when filling columns first) — the surrounding happens in the runlist measurement order, which may be
                                scrambled, not by plate position.</p>
                                <p>The run name follows the pattern
                                <Code>{` <date:YYYYMMDD>_<prefix of the QC standard>_<index>_<run_tag>`}</Code>, e.g. <Code>20250131_Digest-QC_1_a1b2</Code>.
                                QC runs are linked to the submission and its QC standards in the database.</p>
                                <p>Define QC standards in the admin area (Quality Control &rarr; QC Standards).</p>
                            </Callout>
                        </div>
                    </div>
                    <hr />
                    <h3>Well plate format</h3>
                    <p>The runlist is created for a single or multiple well plates. Here you can define how the runlist should be formatted.</p>
                    <div className="flex center-items">
                        <div className="flex flex-column justify-space-between" style={{minWidth: "min(200px,20vw)",minHeight : "130px"}}>
                            
                                <Switch label="Rows first"
                                checked={runlistProps.rows_first}
                                onChange={(e) => setRunlistProps(prevValues => {
                                    return {
                                        ...prevValues,
                                        rows_first: !prevValues.rows_first
                                    }
                                })} />
                                <Switch label="Scramble"
                                checked={runlistProps.scramble}
                                onChange={(e) => setRunlistProps(prevValues => {
                                    return {
                                        ...prevValues,
                                        scramble: !prevValues.scramble
                                    }
                                })} />
                                <Switch label="Scramble across plates"
                                checked={runlistProps.scramble_across_plates}
                                onChange={(e) => setRunlistProps(prevValues => {
                                    return {
                                        ...prevValues,
                                        scramble_across_plates: !prevValues.scramble_across_plates
                                    }
                                })} />
                           
                        </div>
                        <div style={{ maxWidth: "min(600px,70vw)", marginLeft: "2rem" }}>
                        <Callout>
                            <p>The positions will be calculated filling first
                            the {runlistProps.rows_first ? <strong>rows (A1, A2, A3,...)</strong> :
                            <strong>columns (A1, B1, C1,...)</strong>} for the runs/samples.
                                    In case of fractionation, it is assumed that the fractions are adjacent to another.</p>
                                <p>If <strong>scramble</strong> is enabled, the runs will be created in a random order. It is <strong>highly recommended</strong> to measure runs in random order to reduce time dependent bias.</p>
                                <p>If multiple plates are required to fit all runs, then scrambling is performed within (disabled) or across plates (enabled). The latter is only feasible if your instrumentation cooling cabinet fits multiple plates.</p>
                        </Callout>
                    </div>
                    </div>
                    <div className="margin-top--little">
                    <hr />
                    <h3>Well plate design</h3>
                    <p>In total total of <strong>{wellsNeeded}</strong> free well plate positions are required for the sample runs. <br/>
                    Current Selection : <strong>{totalWellsSelected}</strong>.
                    {qcStandardTags.length > 0 ? <>
                        <br/>QC runs: <strong>{qcRunsPlacing} of {qcRunsDesired}</strong> will be placed around the sample runs
                        in measurement order (clustered in the last free wells on the plate)
                        {qcRunsPlacing < qcRunsDesired ? " (limited by the free wells — select more wells to place all)" : ""}.
                    </> : null}</p>
                    </div>

                    <div className="flex center-items flex-wrap" style={{ gap: "0.5rem", marginBottom: "0.75rem" }}>
                        {plates.labels.map((label, i) => {
                            const tag = plates.plateTags?.[label]
                            const plate = (dbPlates || []).find(p => p.tag === tag)
                            // plates already picked in other tabs are not offered again
                            const usedTags = plates.labels.filter(l => l !== label).map(l => plates.plateTags?.[l]).filter(Boolean)
                            const freePlates = plateItems.filter(p => !usedTags.includes(p.tag))
                            return (
                                <div key={label} className="flex center-items"
                                    style={{
                                        border: "1px solid #abb3bf",
                                        borderRadius: "4px",
                                        padding: "0 0.15rem 0 0.5rem",
                                        background: label === plates.activePlateLabel ? "#e5e8eb" : "transparent"
                                    }}>
                                    {/* no plate: clicking the text opens the plate list; with a plate it only switches the tab */}
                                    <Popover placement="bottom-start" disabled={!!tag} content={plateMenu(label, freePlates)}>
                                        <span style={{ marginRight: "0.25rem", cursor: "pointer" }}
                                            onClick={() => setPlates(prev => ({ ...prev, activePlateLabel: label }))}>
                                            {`${i + 1}: ${plate?.name || "no plate"}`}
                                        </span>
                                    </Popover>
                                    <Popover placement="bottom-start" content={plateMenu(label, freePlates)}>
                                        <Button small minimal icon="edit" title="Select plate" />
                                    </Popover>
                                    <Button small minimal icon="cross" title="Remove plate"
                                            disabled={!tag && plates.labels.length === 1}
                                            onClick={() => removePlateTab(label)} />
                                </div>
                            )
                        })}
                        <Button small minimal icon="plus" title="Add plate" onClick={addPlateTab} />
                        <Button small minimal icon="add" text="New plate" onClick={() => setCreatePlateOpen(true)} />
                    </div>

                    {occupiedWells?.length > 0 && (
                        <p className="text--muted">
                            Already used on this plate (cannot be selected): {occupiedWells.map(w => w.position).join(", ")}
                        </p>
                    )}
                    {activePlateTag ? (
                        <WellPlate
                            {...plates.plateDimensions[plates.activePlateLabel]}
                            plateLabel={plates.activePlateLabel}
                            selectedWells={plates.selectedWells[plates.activePlateLabel]}
                            setSelectedWells={setSelectedWellsForPlate}
                            deleteWellPlate={removePlateTab}
                        />
                    ) : null}
                </div>
                </DialogBody>}
            
            <DialogFooter  minimal={true} actions={<div>
                <Button text="Submit" onClick={handleSubmit} icon="list" loading={runlistLoading} disabled={runlistLoading || !isFormValid} intent="primary"/>
                <Button text="Reset" onClick={resetDialog} icon="reset"/>
                <Button text="Cancel" onClick={handleClose} intent="danger" disabled={runlistLoading}/>
            </div>} />

            <PlateCreateDialog
                isOpen={createPlateOpen}
                onClose={() => setCreatePlateOpen(false)}
                onCreated={(plate) => { refetchPlates(); addPlateWithPlate(plate) }}
            />
        </Dialog>
    )
}