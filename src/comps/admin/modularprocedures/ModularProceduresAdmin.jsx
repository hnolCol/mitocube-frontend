import { Alert, Callout, Dialog, DialogBody } from "@blueprintjs/core";
import { useState } from "react";
import { useNavigate } from "react-router";
import _ from "lodash";
import { api } from "@/api";
import { queryClient } from "@/api/queryClient";
import { APIAxiosError } from "@/comps/core/base/states/APIError";
import { AddButton } from "@/comps/core/base/buttons/AddButton";
import { ModularProcedureForm } from "@/comps/modularprocedures/ModularProcedureForm";
import { ExecutionStateChip, formatExecutionTime } from "@/comps/modularprocedures/Shared";
import { ExecutionReportButtons } from "@/comps/modularprocedures/ExecutionReport";

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend; below that (incl. group curators/PIs) only the restricted-area callout is shown

/**
 * Admin view to create, edit and publish modular procedures
 * (facility workflow modules similar to SOPs).
 */
export function ModularProceduresAdmin({ userRole }) {

    const isCurator = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= CURATOR_ROLE

    const [dialogProps, setDialogProps] = useState({ isOpen: false, editMode: false, procedure_tag: null })
    const [linkDialogProps, setLinkDialogProps] = useState({ isOpen: false, procedure_tag: null })
    const [executionsDialogProps, setExecutionsDialogProps] = useState({ isOpen: false, procedure_tag: null })
    const [linkSubmissionTag, setLinkSubmissionTag] = useState("")
    const [alertProps, setAlertProps] = useState({ isOpen: false })
    const [refetchTrigger, setRefetchTrigger] = useState(undefined)

    const { data: procedure_tags, isLoading, isError, error, refetch } =
        api.modularProcedures.query.useGetModularProceduresByQuery({})

    const { mutate: postProcedure, isPending: insertIsPending, isError: insertIsError, error: insertError } =
        api.modularProcedures.modify.usePostModularProcedure()
    const { mutate: updateProcedure, isPending: updateIsPending, isError: updateIsError, error: updateError } =
        api.modularProcedures.modify.useUpdateModularProcedure()
    const { mutate: publishProcedure, isError: publishIsError, error: publishError } =
        api.modularProcedures.modify.usePublishModularProcedure()
    const { mutate: linkSubmission, isError: linkIsError, error: linkError } =
        api.modularProcedures.modify.useLinkModularProcedureToSubmission()
    const { mutate: createVersion } =
        api.modularProcedures.modify.useCreateModularProcedureVersion()
    const { mutate: retireProcedure, isError: retireIsError, error: retireError } =
        api.modularProcedures.modify.useRetireModularProcedure()

    const handleInsert = (procedure) => {
        postProcedure(procedure, {
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: ["getModularProcedure"] })
                setDialogProps({ isOpen: false })
                setAlertProps({ isOpen: true, message: "Modular procedure created as draft." })
                refetch()
            }
        })
    }

    const handleUpdate = (procedure) => {
        updateProcedure({ tag: dialogProps.procedure_tag, ...procedure }, {
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: ["getModularProcedure"] })
                setDialogProps({ isOpen: false, editMode: false, procedure_tag: null })
                setAlertProps({ isOpen: true, message: "Modular procedure updated." })
                refetch()
            }
        })
    }

    const handlePublish = (procedure_tag) => {
        if (!window.confirm("Publish this modular procedure?\n\n" +
            "Publishing freezes the procedure with a SHA-256 content hash — it cannot be edited afterwards. " +
            "To change it later, a new draft version must be created from the published one.")) return
        publishProcedure({ tag: procedure_tag }, {
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: ["getModularProcedure", procedure_tag] })
                setAlertProps({ isOpen: true, message: "Modular procedure published. It is now immutable and has a content hash." })
                refetch()
            }
        })
    }

    const handleRetire = (procedure_tag) => {
        if (!window.confirm("Retire this modular procedure? It stays reproducible forever (content, hash and history) " +
            "but can no longer be assigned or executed.")) return
        retireProcedure({ tag: procedure_tag }, {
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: ["getModularProcedure", procedure_tag] })
                setAlertProps({ isOpen: true, message: "Modular procedure retired. It stays visible with its content and hash, but can no longer be assigned or executed." })
                refetch()
            }
        })
    }

    const handleCreateVersion = (procedure_tag) => {
        createVersion({ tag: procedure_tag }, {
            onSuccess: (newVersion) => {
                queryClient.invalidateQueries({ queryKey: ["getModularProcedure"] })
                refetch()
                setAlertProps({ isOpen: true, message: `Draft version ${newVersion.version} created. It is a copy of the published version and can be edited and published independently.` })
                setDialogProps({ isOpen: true, editMode: true, procedure_tag: newVersion.tag })
            }
        })
    }

    const handleLink = () => {
        linkSubmission({ tag: linkDialogProps.procedure_tag, submission_tag: linkSubmissionTag }, {
            onSuccess: () => {
                setLinkDialogProps({ isOpen: false, procedure_tag: null })
                setLinkSubmissionTag("")
                setAlertProps({ isOpen: true, message: "Submission assigned to the modular procedure." })
            }
        })
    }

    return <div className="div--expand padding--medium flex-column--full-height">
        <Alert isOpen={alertProps.isOpen} intent="success" confirmButtonText="OK"
            onClose={() => setAlertProps({ isOpen: false })}>
            <p>{alertProps.message}</p>
        </Alert>

        <Dialog style={{ width: "min(950px,70vw)" }} isOpen={dialogProps.isOpen}
            onClose={() => setDialogProps({ isOpen: false })} title="Modular Procedure"
            canOutsideClickClose={false} canEscapeKeyClose={true}>
            <DialogBody>
                {dialogProps.isOpen ?
                    <ModularProcedureForm
                        procedure_tag={dialogProps.editMode ? dialogProps.procedure_tag : null}
                        isPending={dialogProps.editMode ? updateIsPending : insertIsPending}
                        isError={dialogProps.editMode ? updateIsError : insertIsError}
                        error={dialogProps.editMode ? updateError : insertError}
                        onSubmit={dialogProps.editMode ? handleUpdate : handleInsert}
                        onCancel={() => setDialogProps({ isOpen: false, editMode: false, procedure_tag: null })} /> : null}
            </DialogBody>
        </Dialog>

        <Dialog isOpen={linkDialogProps.isOpen}
            onClose={() => setLinkDialogProps({ isOpen: false, procedure_tag: null })}
            title="Assign Submission" canOutsideClickClose={false} canEscapeKeyClose={true}>
            <DialogBody>
                <p>Enter the tag of the submission to assign to this modular procedure.</p>
                <input className="text-input" type="text" placeholder="Submission tag"
                    value={linkSubmissionTag} onChange={(e) => setLinkSubmissionTag(e.target.value)} />
                {linkIsError ? <APIAxiosError error={linkError} /> : null}
                <div className="flex center-items justify-end" style={{ gap: "1rem", marginTop: "1rem" }}>
                    <button className="basic-button basic-button--highlighted"
                        disabled={linkSubmissionTag.length === 0} onClick={handleLink}>Assign</button>
                    <button className="basic-button"
                        onClick={() => setLinkDialogProps({ isOpen: false, procedure_tag: null })}>Cancel</button>
                </div>
            </DialogBody>
        </Dialog>

        <div className="flex flex-column margin--medium padding--medium gap--medium-small">
            <h3>Modular Procedures</h3>
            {!isCurator ?
                <Callout className="margin-bottom--medium" intent="warning" icon="warning-sign">
                    Restricted area : modular procedure management is reserved for curators and admins.
                    You can view the procedures, but creating, editing and publishing is disabled for your account.
                </Callout> : null}
            <p className="font-size--small" style={{ color: "#888" }}>
                Modular procedures are facility workflow modules (similar to SOPs) built from a title, a description,
                condition applications and linked protocols. Drafts can be edited; publishing freezes the procedure
                with a SHA-256 content hash.
            </p>
            {isCurator ? <div className="flex">
                <AddButton onSelect={() => setDialogProps({ isOpen: true, editMode: false })} />
                <div>Insert Modular Procedure</div>
            </div> : null}
            {isError ? <APIAxiosError error={error} /> : null}
        </div>

        {isLoading ? <div className="padding--medium">Loading modular procedures ...</div> :
            <div className="flex flex-column" style={{ gap: "0.5rem", padding: "0 2rem" }}>
                {procedure_tags?.map((procedure_tag) =>
                    <AdminProcedureItem key={procedure_tag} procedure_tag={procedure_tag}
                        isCurator={isCurator} trigger={refetchTrigger}
                        onEdit={() => setDialogProps({ isOpen: true, editMode: true, procedure_tag })}
                        onPublish={() => handlePublish(procedure_tag)}
                        onLink={() => setLinkDialogProps({ isOpen: true, procedure_tag })}
                        onExecutions={() => setExecutionsDialogProps({ isOpen: true, procedure_tag })}
                        onNewVersion={() => handleCreateVersion(procedure_tag)}
                        onRetire={() => handleRetire(procedure_tag)} />)}
                {procedure_tags?.length === 0 ?
                    <div className="padding--medium" style={{ color: "#888" }}>No modular procedures yet.</div> : null}
            </div>}

        {publishIsError ? <div className="padding--medium"><APIAxiosError error={publishError} /></div> : null}
        {retireIsError ? <div className="padding--medium"><APIAxiosError error={retireError} /></div> : null}
        {executionsDialogProps.isOpen ?
            <ProcedureExecutionsDialog procedure_tag={executionsDialogProps.procedure_tag}
                onClose={() => setExecutionsDialogProps({ isOpen: false, procedure_tag: null })} /> : null}
    </div>
}

function AdminProcedureItem({ procedure_tag, isCurator, onEdit, onPublish, onLink, onExecutions, onNewVersion, onRetire }) {

    const { data: procedure } = api.modularProcedures.query.useGetModularProcedureByTag({ tag: procedure_tag })
    const isDraft = procedure?.status === "DRAFT"
    const isRetired = procedure?.status === "RETIRED"

    return <div style={{
        border: "1px solid #ccc", borderRadius: "6px", background: "#fff",
        padding: "0.75rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem",
        opacity: isRetired ? 0.6 : 1,
        filter: isRetired ? "grayscale(0.9)" : undefined
    }}>
        <div>
            <div className="flex center-items" style={{ gap: "0.5rem" }}>
                <strong>{procedure?.title || procedure_tag}</strong>
                <span style={{
                    fontSize: "0.75rem", borderRadius: "4px", padding: "0 0.25rem",
                    color: isDraft ? "#c87619" : (isRetired ? "#8f99a8" : "#238551"),
                    border: `1px solid ${isDraft ? "#c87619" : (isRetired ? "#8f99a8" : "#238551")}`
                }}>{procedure?.status || ""}</span>
                {isRetired ? <span className="font-size--smallest" style={{ color: "#8f99a8" }}>
                    retired — kept forever for reproducibility, no longer assignable or executable
                </span> : null}
                {_.isFinite(_.toNumber(procedure?.version)) && _.toNumber(procedure?.version) > 1 ?
                    <span className="font-size--small" style={{ color: "#888" }}>v{procedure.version}</span> : null}
            </div>
            <div className="font-size--small" style={{ color: "#666" }}>
                {procedure?.description ? procedure.description.substring(0, 140) : ""}
            </div>
            <div className="font-size--small" style={{ color: "#888" }}>
                {procedure?.condition_application_tags?.length || 0} condition applications,
                {" "}{procedure?.protocol_tags?.length || 0} protocols
                {procedure?.pubmed_ids?.length ? `, ${procedure.pubmed_ids.length} PubMed refs` : ""}
                {(procedure?.max_output_wells_per_sample || procedure?.min_output_wells_per_sample > 1) ?
                    `, ${procedure.min_output_wells_per_sample || 1}${procedure?.max_output_wells_per_sample ?
                        `–${procedure.max_output_wells_per_sample === (procedure.min_output_wells_per_sample || 1) ? "" : procedure.max_output_wells_per_sample}`
                        : ""} output well${(procedure.max_output_wells_per_sample || procedure.min_output_wells_per_sample || 1) > 1 ? "s" : ""} per sample`
                    : ""}
                {procedure?.content_hash ? `, hash ${procedure.content_hash.substring(0, 12)}...` : ""}
            </div>
        </div>
        <div className="flex" style={{ gap: "0.5rem", flexShrink: 0 }}>
            {isCurator ? <>
                {isDraft ? <button className="basic-button basic-button--small" onClick={onEdit}>Edit</button> : null}
                {isDraft ? <button className="basic-button basic-button--small basic-button--highlighted" onClick={onPublish}>Publish</button> : null}
                {procedure?.status === "PUBLISHED" ? <button className="basic-button basic-button--small" onClick={onNewVersion}>New version</button> : null}
                {procedure?.status === "PUBLISHED" ? <button className="basic-button basic-button--small" onClick={onRetire}>Retire</button> : null}
                {!isRetired ? <button className="basic-button basic-button--small" onClick={onLink}>Assign submission</button> : null}
            </> : null}
            {procedure?.status !== "DRAFT" ?
                <button
                    title="List the executions of this module and open their designs in the read-only inspection view"
                    onClick={onExecutions}
                    style={{ border: "1px solid #ddd", background: "transparent", borderRadius: "4px",
                        cursor: "pointer", padding: "0.1rem 0.35rem", fontSize: "0.7rem",
                        color: "#666", whiteSpace: "nowrap", flexShrink: 0 }}>
                    Executions
                </button> : null}
        </div>
    </div>
}

/**
 * @description Dialog listing the executions of one modular procedure with their states —
 * each execution opens in the read-only inspection view (also downloadable as a report).
 * @returns {JSX.Element}
 */
function ProcedureExecutionsDialog({ procedure_tag, onClose }) {
    const navigate = useNavigate()
    const { data: executions, isLoading, isError, error } =
        api.modularProcedures.execute.useQueryModularProcedureExecutions({ search_procedure_tag: procedure_tag })
    return <Dialog style={{ width: "min(850px,70vw)" }} isOpen={_.isString(procedure_tag)}
        onClose={onClose} title="Modular Procedure Executions">
        <DialogBody>
            <p className="font-size--small" style={{ color: "#888" }}>
                Every execution of this module with its state — <strong>Inspect</strong> opens the plate design
                (samples, transfer map, per-well values) in the read-only inspection view.
            </p>
            {isLoading ? <div className="padding--medium">Loading executions ...</div> :
                isError ? <APIAxiosError error={error} /> :
                (_.isArray(executions) ? executions : []).length === 0 ?
                    <div className="padding--medium" style={{ color: "#888" }}>No executions of this module yet.</div> :
                    <div style={{ maxHeight: "50vh", overflowY: "auto" }}>
                        {(_.isArray(executions) ? executions : []).map((execution) =>
                            <div key={execution.tag} className="flex center-items justify-between"
                                style={{ gap: "0.5rem", padding: "0.3rem 0", borderBottom: "1px solid #eee" }}>
                                <div className="flex center-items" style={{ gap: "0.5rem", minWidth: 0 }}>
                                    <span className="font-size--small" style={{ fontWeight: 600 }}>{execution.tag}</span>
                                    <ExecutionStateChip status={execution.status} />
                                    <span className="font-size--smallest" style={{ color: "#888" }}>
                                        {formatExecutionTime(execution.created_at)}
                                        {_.isNumber(execution.finished_at) ? ` → ${formatExecutionTime(execution.finished_at)}` : ""}
                                        {` · ${execution.n_input_wells || 0} → ${execution.n_output_wells || 0} wells`}
                                    </span>
                                </div>
                                <div className="flex center-items" style={{ gap: "0.5rem", flexShrink: 0 }}>
                                    {execution.status !== "DRAFT" ?
                                        <ExecutionReportButtons execution={execution} /> : null}
                                    <button className="basic-button basic-button--small"
                                        title={execution.status === "DRAFT" ?
                                            "Open the saved draft setup" :
                                            "Open the plate design of this execution in the read-only inspection view"}
                                        onClick={() => navigate(`/modular-procedures/setup/${execution.tag}`)}>
                                        Inspect
                                    </button>
                                </div>
                            </div>)}
                    </div>}
        </DialogBody>
    </Dialog>
}
