import PropTypes from "prop-types"
import _ from "lodash"
import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Alert, Button, Callout, Checkbox, Dialog, FormGroup, HTMLTable, InputGroup, Switch } from "@blueprintjs/core"
import { api } from "@/api"
import Loading from "@/comps/core/base/loading"
import { Header } from "@/comps/core/base/Header"

const GROUP_CURATOR_ROLE = 2
const AMINO_ACIDS = ["A", "R", "N", "D", "C", "E", "Q", "G", "H", "I", "L", "K", "M", "F", "P", "S", "T", "W", "Y", "V"]

function ModificationForm({ formProps, setFormProps }) {
    const setField = (field, value) => setFormProps(prev => ({ ...prev, [field]: value }))
    return (
        <div>
            <FormGroup label="Value" labelFor="mod-value" helperText="The trait value, e.g. 'phospho'. Must not contain ':'.">
                <InputGroup id="mod-value" value={formProps.value || ""} onChange={e => setField("value", e.target.value)} disabled={formProps.__edit === true} />
            </FormGroup>
            <FormGroup label="Display name" labelFor="mod-text">
                <InputGroup id="mod-text" value={formProps.text || ""} onChange={e => setField("text", e.target.value)} />
            </FormGroup>
            <FormGroup label="Description" labelFor="mod-description">
                <InputGroup id="mod-description" value={formProps.description || ""} onChange={e => setField("description", e.target.value)} />
            </FormGroup>
            <div style={{ display: "flex", gap: "12px" }}>
                <FormGroup label="UniMod id" labelFor="mod-unimod" style={{ width: "120px" }}>
                    <InputGroup id="mod-unimod" value={formProps.unimod_id ?? ""} onChange={e => setField("unimod_id", e.target.value === "" ? "" : Number(e.target.value))} />
                </FormGroup>
                <FormGroup label="Prefix" labelFor="mod-prefix" helperText="Site notation, e.g. 'p' (pS473)" style={{ width: "120px" }}>
                    <InputGroup id="mod-prefix" value={formProps.prefix || ""} onChange={e => setField("prefix", e.target.value)} />
                </FormGroup>
                <FormGroup label="Mass shift (Da)" labelFor="mod-mass" style={{ width: "160px" }}>
                    <InputGroup id="mod-mass" value={formProps.mass_shift ?? ""} onChange={e => setField("mass_shift", e.target.value === "" ? "" : Number(e.target.value))} />
                </FormGroup>
                <FormGroup label="Priority" labelFor="mod-priority" style={{ width: "100px" }}>
                    <InputGroup id="mod-priority" value={formProps.priority ?? 500} onChange={e => setField("priority", e.target.value === "" ? "" : Number(e.target.value))} />
                </FormGroup>
            </div>
            <FormGroup label="Target amino acids">
                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                    {AMINO_ACIDS.map(aa => (
                        <Checkbox
                            key={aa}
                            label={aa}
                            checked={_.includes(formProps.amino_acids || [], aa)}
                            onChange={e => setField("amino_acids", e.target.checked
                                ? _.concat(formProps.amino_acids || [], [aa])
                                : _.without(formProps.amino_acids || [], aa))}
                        />
                    ))}
                </div>
            </FormGroup>
            {formProps.__edit === true && (
                <FormGroup label="Hidden">
                    <Switch checked={formProps.hidden === true} onChange={e => setField("hidden", e.target.checked)} label="Only selectable where the parent attribute gates it (e.g. after selecting PTM Enrichment)" />
                </FormGroup>
            )}
        </div>
    )
}

ModificationForm.propTypes = {
    formProps: PropTypes.object.isRequired,
    setFormProps: PropTypes.func.isRequired
}

function ModificationError({ error }) {
    if (!error) return null
    const detail = error?.response?.data?.detail
    return (
        <Callout intent="danger" style={{ marginTop: "8px" }}>
            {typeof detail === "string" ? detail : "The request failed."}
        </Callout>
    )
}

ModificationError.propTypes = {
    error: PropTypes.object
}

function AddModificationDialog({ isOpen, onClose }) {
    const queryClient = useQueryClient()
    const [formProps, setFormProps] = useState({})
    const [error, setError] = useState(null)
    const { mutate: postModification, isPending } = api.modifications.modifyModifications.usePostModification()

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["getModifications"] })

    const handleAdd = () => {
        setError(null)
        if (_.isEmpty(_.trim(formProps.value)) || _.isEmpty(_.trim(formProps.text))) {
            setError({ response: { data: { detail: "Value and display name are required." } } })
            return
        }
        if (!_.isNumber(formProps.unimod_id) || !_.isNumber(formProps.mass_shift)) {
            setError({ response: { data: { detail: "UniMod id and mass shift are required numbers." } } })
            return
        }
        postModification({
            attribute_tag: "att_peptide_modification",
            value: _.trim(formProps.value),
            text: _.trim(formProps.text),
            description: formProps.description || "",
            priority: _.isNumber(formProps.priority) ? formProps.priority : 500,
            unimod_id: formProps.unimod_id,
            prefix: _.isEmpty(formProps.prefix) ? null : _.trim(formProps.prefix).toLowerCase(),
            mass_shift: formProps.mass_shift,
            amino_acids: formProps.amino_acids || [],
            hidden: formProps.hidden === true
        }, {
            onSuccess: () => { invalidate(); onClose(true) },
            onError: err => setError(err)
        })
    }

    return (
        <Dialog title="Add modification" isOpen={isOpen} onClose={() => onClose(false)} canOutsideClickClose={false}>
            <div style={{ padding: "16px", maxWidth: "640px" }}>
                <ModificationForm formProps={formProps} setFormProps={setFormProps} />
                <ModificationError error={error} />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "12px" }}>
                    <Button text="Cancel" onClick={() => onClose(false)} />
                    <Button intent="primary" text={isPending ? "Adding..." : "Add modification"} onClick={handleAdd} disabled={isPending} />
                </div>
            </div>
        </Dialog>
    )
}

function EditModificationDialog({ modification, isOpen, onClose }) {
    const queryClient = useQueryClient()
    const [formProps, setFormProps] = useState({})
    const [error, setError] = useState(null)
    const { mutate: editModification, isPending } = api.modifications.modifyModifications.useEditModification()

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["getModifications"] })

    const handleEdit = () => {
        setError(null)
        if (_.isEmpty(_.trim(formProps.text))) {
            setError({ response: { data: { detail: "The display name is required." } } })
            return
        }
        editModification({
            tag: modification.tag,
            modification: {
                attribute_tag: modification.attribute_tag,
                value: modification.value,
                text: _.trim(formProps.text),
                description: formProps.description || "",
                priority: _.isNumber(formProps.priority) ? formProps.priority : 500,
                unimod_id: formProps.unimod_id,
                prefix: _.isEmpty(formProps.prefix) ? null : _.trim(formProps.prefix).toLowerCase(),
                mass_shift: formProps.mass_shift,
                amino_acids: formProps.amino_acids || [],
                hidden: formProps.hidden === true
            }
        }, {
            onSuccess: () => { invalidate(); onClose(true) },
            onError: err => setError(err)
        })
    }

    // seed the form once when a modification is opened
    const [seededTag, setSeededTag] = useState(null)
    if (isOpen && modification && modification.tag !== seededTag) {
        setSeededTag(modification.tag)
        setFormProps({
            text: modification.text,
            description: modification.description || "",
            unimod_id: modification.unimod_id,
            prefix: modification.prefix || "",
            mass_shift: modification.mass_shift,
            priority: modification.priority,
            amino_acids: modification.amino_acids || [],
            hidden: modification.hidden
        })
    }

    return (
        <Dialog title={`Edit ${modification?.text || ""}`} isOpen={isOpen} onClose={() => onClose(false)} canOutsideClickClose={false}>
            <div style={{ padding: "16px", maxWidth: "640px" }}>
                {modification && <ModificationForm formProps={{ ...formProps, value: modification.value, __edit: true }} setFormProps={setFormProps} />}
                <ModificationError error={error} />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "12px" }}>
                    <Button text="Cancel" onClick={() => onClose(false)} />
                    <Button intent="primary" text={isPending ? "Saving..." : "Save"} onClick={handleEdit} disabled={isPending} />
                </div>
            </div>
        </Dialog>
    )
}

function ModificationRow({ modification, userRole, onEdit, onDelete }) {
    return (
        <tr>
            <td style={{ fontFamily: "monospace", fontSize: "12px" }}>{modification.value}</td>
            <td>{modification.text}</td>
            <td style={{ fontFamily: "monospace" }}>{modification.prefix || "—"}</td>
            <td>{modification.unimod_id}</td>
            <td>{_.round(modification.mass_shift, 4)}</td>
            <td>{(modification.amino_acids || []).join(" ")}</td>
            <td>{modification.hidden ? "hidden" : "visible"}</td>
            {userRole >= GROUP_CURATOR_ROLE && (
                <td style={{ whiteSpace: "nowrap" }}>
                    <Button small={true} minimal={true} intent="primary" text="Edit" onClick={() => onEdit(modification)} />
                    <Button small={true} minimal={true} intent="danger" text="Delete" onClick={() => onDelete(modification)} />
                </td>
            )}
        </tr>
    )
}

ModificationRow.propTypes = {
    modification: PropTypes.object.isRequired,
    userRole: PropTypes.number,
    onEdit: PropTypes.func.isRequired,
    onDelete: PropTypes.func.isRequired
}

export function AdminModifications({ authenticationStatus }) {
    const queryClient = useQueryClient()
    const userRole = _.get(authenticationStatus, "role", 0)
    const [addOpen, setAddOpen] = useState(false)
    const [editModification, setEditModification] = useState(null)
    const [deleteModification, setDeleteModification] = useState(null)
    const [deleteError, setDeleteError] = useState(null)
    const { mutate: deleteModificationMutation, isPending: deleteIsPending } = api.modifications.modifyModifications.useDeleteModification()

    const { data: modifications, isLoading } = api.modifications.queryModifications.useGetModifications({ include_hidden: true }, { enabled: true })

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["getModifications"] })

    const handleDeleteConfirm = () => {
        setDeleteError(null)
        deleteModificationMutation({ tag: deleteModification.tag }, {
            onSuccess: () => { invalidate(); setDeleteModification(null) },
            onError: err => setDeleteError(err)
        })
    }

    return (
        <div className="div--expand padding--medium">
            <div className="flex flex-column margin--medium padding--medium gap--medium-small">
                <div className="flex" style={{ alignItems: "center", justifyContent: "space-between" }}>
                    <h3>Modifications</h3>
                    {userRole >= GROUP_CURATOR_ROLE && (
                        <Button intent="primary" text="Add modification" onClick={() => setAddOpen(true)} />
                    )}
                </div>
                <p style={{ color: "#6b757d", fontSize: "13px" }}>
                    The modification vocabulary used by the PTM site analytics: the UniMod id links modified precursors to their sites,
                    the prefix defines the site notation (e.g. 'p' for AKT1 pS473). Modifications with the UniMod id are the basis of
                    the precursor-to-site collapse.
                </p>
                {isLoading ? (
                    <Loading />
                ) : (
                    <HTMLTable interactive={true} striped={true} style={{ width: "100%" }}>
                        <thead>
                            <tr>
                                <th>Value</th>
                                <th>Display name</th>
                                <th>Prefix</th>
                                <th>UniMod id</th>
                                <th>Mass shift (Da)</th>
                                <th>Amino acids</th>
                                <th>Visibility</th>
                                {userRole >= GROUP_CURATOR_ROLE && <th>Actions</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {(modifications || []).map(modification => (
                                <ModificationRow
                                    key={modification.tag}
                                    modification={modification}
                                    userRole={userRole}
                                    onEdit={setEditModification}
                                    onDelete={setDeleteModification}
                                />
                            ))}
                        </tbody>
                    </HTMLTable>
                )}
            </div>
            <AddModificationDialog isOpen={addOpen} onClose={() => setAddOpen(false)} />
            <EditModificationDialog modification={editModification} isOpen={editModification !== null} onClose={() => setEditModification(null)} />
            <Alert
                isOpen={deleteModification !== null}
                cancelButtonText="Cancel"
                confirmButtonText={deleteIsPending ? "Deleting..." : "Delete"}
                intent="danger"
                loading={deleteIsPending}
                onConfirm={handleDeleteConfirm}
                onCancel={() => { setDeleteModification(null); setDeleteError(null) }}
            >
                <p>
                    Delete the modification <strong>{deleteModification?.text}</strong>?
                    Sites and modified precursors referencing it lose their link to the modification vocabulary
                    (the site collapse for this UniMod id stops working).
                </p>
                <ModificationError error={deleteError} />
            </Alert>
        </div>
    )
}

AdminModifications.propTypes = {
    authenticationStatus: PropTypes.object
}
