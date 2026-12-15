import { Tab, Tabs } from "@blueprintjs/core"
import { useState, useMemo, useEffect } from "react"
import { useOutletContext, Link } from "react-router"
import { api } from "@/api"
import _ from "lodash"
// the runlist can be measured with multiple instruments (e.g. LC system + mass spectrometer)
const instrumentsText = (rl) => (rl.instruments || []).map(i => i.text).filter(Boolean).join(" \u00b7 ") || null
const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend; curators and admins are >= 3
import APIError from "../../core/error/APIerror"
import Loading from "../../core/base/loading"
import { WellPosition } from "../../core/plate/wellplate"
import { RunlistCreatorDialog } from "@/comps/submission/view/dialogs/RunlistDialog"
import { PlatePrintButton } from "@/comps/admin/plates/PlatePrintButton"
import { objectToKeyValueString, arrayObjectsToString, downloadTxtFile  } from "@/services/downloads/txt"
import { CreatedAt } from "../../core/metrics/CreatedAt"

// Sort key for runs. Returns a tuple of [sample_index, fraction_index] for sorting purposes. 
const runSortKey = (name) => {
    const p = name.split("_")
    const isNum = (t) => /^\\d+$/.test(t ?? "")
    const sample = isNum(p[3]) ? parseInt(p[3], 10) : isNum(p[4]) ? parseInt(p[4], 10) : Infinity
    const fracToken = p.find(t => /^frac-\\d+$/.test(t))
    const frac = fracToken ? parseInt(fracToken.slice(5), 10) : 0
    return [sample, frac]
}

const runKey = (run) =>
    run.fraction_index != null
        ? [run.sample_index ?? Infinity, run.fraction_index]
        : runSortKey(run.name)


function Run({ run }) {
    return (
        <div className="div--round bg--lightgrey padding--medium flex justify-space-between center-items margin--little">
            <div className="flex center-items">
                <WellPosition position={run.position} />
                <div className="margin-left--medium">
                    <div className="font-weight--bold">{run.name}</div>
                    <div className="font-size--small text--muted">{run.plate_name ?? run.plate_tag ?? `Plate ${run.plate_index + 1}`}</div>
                </div>
            </div>
            {run.aggregated_samples?.length > 0 && (
                <div className="text--muted font-size--small">
                    {run.aggregated_samples.length} samples pooled
                </div>
            )}
        </div>
    )
}

function Runlist() {
    
    const { submission_tag, authenticationStatus } = useOutletContext()
    const [dialogOpen, setDialogOpen] = useState(false)
    const [selectedRlTag, setSelectedRlTag] = useState(null)

    const canCreateRunlist = _.isFinite(_.toNumber(authenticationStatus?.role)) && _.toNumber(authenticationStatus?.role) >= CURATOR_ROLE

    const { data: plates } = api.plates.plates.useGetPlates()
    const plateByTag = useMemo(() => _.keyBy(plates, "tag"), [plates])

    const { data: runlists, isLoading, isFetching, isSuccess, isError, error, refetch } =
        api.submissions.runlist.useGetRunlists({ tag: submission_tag })

    const { mutate: deleteRunlist, isLoading: isDeleting } = api.submissions.runlist.useDeleteRunlist({
        onSuccess: () => refetch()
    })
        
    const { data: samplesFull, isSuccess: samplesFullSuccess } =
        api.submissions.samples.useGetSubmissionSamplesFull(
            { tag: submission_tag },
            { enabled: _.isString(submission_tag), staleTime: 300000 }
        )

    const { data: title } = api.submissions.title.useGetSubmissionTitle(
        { tag: submission_tag },
        { enabled: _.isString(submission_tag) }
    )

    // keep the tab selection pointed at a valid runlist
    useEffect(() => {
        if (!runlists || runlists.length === 0) {
            setSelectedRlTag(null)
            return
        }
        if (!selectedRlTag || !runlists.some(rl => rl.tag === selectedRlTag)) {
            setSelectedRlTag(runlists[0].tag)
        }
    }, [runlists])

    const activeRunlist = useMemo(
        () => runlists?.find(rl => rl.tag === selectedRlTag) ?? null,
        [runlists, selectedRlTag]
    )

    const plateGroups = useMemo(() => {
        if (!activeRunlist) return []
        const sortedRuns = [...activeRunlist.runs].sort((a, b) => {
            const [sa, fa] = runKey(a)
            const [sb, fb] = runKey(b)
            return sa - sb || fa - fb
        })
        const groups = []
        sortedRuns.forEach(run => {
            const last = groups[groups.length - 1]
            if (!last || last.plate_index !== run.plate_index) {
                groups.push({
                    plate_index: run.plate_index,
                    plate_tag: run.plate_tag,
                    plate_name: run.plate_name,
                    runs: [run]
                })
            } else {
                last.runs.push(run)
            }
        })
        return groups
    }, [activeRunlist])

    const exportRunlistToTxtFile = (runlist) => {
        if (!runlist) return
        const { instruments, ...info } = runlist
        // the runlist can have multiple instruments, export their tags as a readable list in the download
        const infoString = objectToKeyValueString({
            obj: { ...info, "instruments": (instruments || []).map(i => i.tag).filter(Boolean).join(", ") },
            ignoreKeys: ["runs"]
        })
        const runString = arrayObjectsToString({ array: runlist.runs, ignoreKeys: ["measured_at"] })
        downloadTxtFile(`${infoString}\n\n\n${runString}`, `${submission_tag}-${runlist.tag}-${runlist.n_runs}-runs.txt`)
    }

    const handleDeleteRunlist = (rl_tag) => {
        if (window.confirm("Are you sure you want to delete this runlist? This action cannot be undone.")) {
            deleteRunlist({ tag: submission_tag, rl_tag })
        }
    }


    // Build submission object that RunlistCreatorDialog expects
    const submission = useMemo(() => {
        if (!samplesFullSuccess || !samplesFull) return null

        // Build samples_attributes: {att_compound: {"att_compound:dmso": [0,1,2...]}}
        // sample.attributes values are condition application tree nodes (objects with trait_tag)
        const samples_attributes = {}
        samplesFull.forEach(sample => {
            Object.entries(sample.attributes || {}).forEach(([attr_tag, nodes]) => {
                if (!samples_attributes[attr_tag]) samples_attributes[attr_tag] = {}
                nodes.forEach(node => {
                    const trait_tag = _.isString(node) ? node : node?.trait_tag
                    if (!_.isString(trait_tag)) return
                    if (!samples_attributes[attr_tag][trait_tag]) samples_attributes[attr_tag][trait_tag] = []
                    samples_attributes[attr_tag][trait_tag].push(sample.index)
                })
            })
        })

        // Build attributes: {att_compound: {text: "att_compound", tag: "att_compound"}}
        const attributes = {}
        Object.keys(samples_attributes).forEach(attr_tag => {
            attributes[attr_tag] = { text: attr_tag, tag: attr_tag }
        })

        // Build attribute_values_by_tag: {"att_compound:dmso": {text: "dmso", tag: "att_compound:dmso"}}
        const attribute_values_by_tag = {}
        Object.entries(samples_attributes).forEach(([attr_tag, trait_map]) => {
            Object.keys(trait_map).forEach(trait_tag => {
                attribute_values_by_tag[trait_tag] = {
                    text: trait_tag.split(":").pop(),
                    tag: trait_tag
                }
            })
        })

        return {
            tag: submission_tag,
            label: submission_tag,
            title: title || submission_tag,
            n_samples: samplesFull.length,
            samples_attributes,
            attributes,
            attribute_values_by_tag
        }
    }, [samplesFull, samplesFullSuccess, submission_tag, title])

    return (
        <div className="padding--medium">
            <div className="flex center-items justify-space-between">
                <h2>Runlists</h2>
                {canCreateRunlist ? (
                    <button
                        className="basic-button--small"
                        onClick={() => setDialogOpen(true)}
                        disabled={!submission}
                    >
                        Create Runlist
                    </button>
                ) : null}
            </div>
            <p>Find the analytical runs associated with the project below. A submission can have several runlists e.g. if the same samples are measured with two different setups.</p>

            {isLoading || isFetching ? <Loading /> :
                isError ? (
                    error?.response?.status === 404 ? (
                        <p className="text--muted">No runlists found.</p>
                    ) : (
                        <APIError error={error} />
                    )
                ) :
                isSuccess && runlists?.length > 0 ? (
                    <div>
                        <Tabs
                            id="runlist-tabs"
                            selectedTabId={selectedRlTag}
                            onChange={(newTabId) => setSelectedRlTag(newTabId)}
                        >
                            {runlists.map(rl => (
                                <Tab
                                    key={rl.tag}
                                    id={rl.tag}
                                    title={<span>
                                        <strong>{instrumentsText(rl) ?? "No instrument"}</strong>
                                        {` \u00b7 ${rl.n_runs} runs`}
                                        {rl.fractionated ? ` \u00b7 ${rl.n_fractions} fractions` : ""}
                                    </span>}
                                />
                            ))}
                        </Tabs>

                        {activeRunlist && (
                            <div className="margin-top--medium">
                                <div className="flex center-items justify-space-between margin-bottom--medium">
                                    <div>
                                        <h3 className="margin--none" style={{ fontSize: "1rem" }}>
                                        {instrumentsText(activeRunlist) ?? "No instrument"} · {activeRunlist.n_runs} runs
                                        </h3>
                                        <div className="text--muted" style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>
                                            {activeRunlist.n_plates} plate{activeRunlist.n_plates > 1 ? 's' : ''} •
                                            {activeRunlist.scrambled ? ' Scrambled' : ' Sequential'} •
                                            {activeRunlist.fractionated ? ` ${activeRunlist.n_fractions} fractions` : ' No fractionation'}
                                            {activeRunlist.aggregated_on ? ` \u2022 Pooled on ${activeRunlist.aggregated_on.replace(/^att_/, "")}` : ''}
                                        </div>
                                        <div className="text--muted" style={{ fontSize: "0.8rem" }}>
                                            Created by {activeRunlist.user_firstname} {activeRunlist.user_lastname} • <CreatedAt createdat={activeRunlist.created_at} />                               </div>  
                                    </div>
                                    <div className="flex center-items">
                                        <button
                                            className="basic-button--small"
                                            onClick={() => exportRunlistToTxtFile(activeRunlist)}
                                            style={{ marginRight: "0.5rem" }}
                                        >
                                            Download
                                        </button>
                                        <button
                                            className="basic-button--small basic-button--danger"
                                            onClick={() => handleDeleteRunlist(activeRunlist.tag)}
                                            disabled={isDeleting}
                                        >
                                            {isDeleting ? "Deleting..." : "Delete"}
                                        </button>
                                    </div>
                                </div>
                                <div style={{
                                    maxHeight: '70vh',
                                    overflowY: 'auto',
                                    paddingRight: '0.5rem'
                                }}>
                                    {plateGroups.map(group => {
                                        const plate = group.plate_tag ? plateByTag?.[group.plate_tag] : null
                                        return (
                                        <div key={`plate-${group.plate_index}`}>
                                            <h4 className="margin-top--medium margin-bottom--little flex center-items" style={{ fontSize: "0.9rem", gap: "0.5rem" }}>
                                                Plate {group.plate_index + 1}
                                                {group.plate_name ? ` : ${group.plate_name}` : group.plate_tag ? ` : ${group.plate_tag}` : ""}
                                                {group.plate_tag ? (
                                                    <Link
                                                        to={`/admin/plates?plate=${group.plate_tag}`}
                                                        className="basic-button--small"
                                                        title="View this plate in the plate admin"
                                                    >
                                                        View plate
                                                    </Link>
                                                ) : null}
                                                {canCreateRunlist && plate ? <PlatePrintButton plate={plate} /> : null}
                                                <span className="text--muted font-weight--normal font-size--small">{` (${group.runs.length} runs)`}</span>
                                            </h4>
                                            {group.runs.map(run => <Run key={run.name} run={run} />)}
                                        </div>
                                        )
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                ) : <p className="text--muted">No runlists found.</p>}
            {submission && (
                <RunlistCreatorDialog
                    isOpen={dialogOpen}
                    submission={submission}
                    onClose={() => { setDialogOpen(false); refetch() }}
                />
            )}
        </div>
    )
}

export default Runlist