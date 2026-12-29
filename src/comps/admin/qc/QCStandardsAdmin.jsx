import _ from "lodash"
import { useState } from "react"
import { Alert, Button, Dialog, DialogBody, DialogFooter, FormGroup, HTMLTable, InputGroup, TextArea } from "@blueprintjs/core"
import { api } from "@/api"
import { queryClient } from "@/api/queryClient"
import { RestrictedAreaCallout } from "../../core/base/callouts/RestrictedAreaCallout"
import { ConditionApplicationInput } from "../../core/input/api/ConditionApplicationInput"
import { ConditionApplicationsView } from "../../core/base/condition_applications/ConditionApplicationView"

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend; below that only the restricted-area callout is shown

const EMPTY_FORM = { name: "", vendor: "", description: "", prefix: "" }

/**
 * @description Admin view to define the QC standards (e.g. a HeLa digest or BSA) that QC runs
 * are generated from. The tag of a standard is calculated by the backend as a hash of the
 * identity fields (name, vendor) and is immutable; description and prefix are mutable.
 * Condition applications (e.g. column, gradient) can be linked to a standard and are copied
 * to every new QC run inserted for that standard. Creating, editing, linking and deleting
 * requires at least curator rights.
 * @param {Object} props
 * @param {Number} props.userRole - The role of the signed in user.
 * @returns {JSX.Element} The QC standard management view.
 */
export function QCStandardsAdmin({ userRole }) {

    const isCurator = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= CURATOR_ROLE

    const [dialogProps, setDialogProps] = useState({ isOpen: false, editMode: false, standard: null })
    const [alertProps, setAlertProps] = useState({ isOpen: false, message: "", intent: "success" })
    const [form, setForm] = useState(EMPTY_FORM)
    const [caTags, setCATags] = useState([])

    const { data: standards, isLoading, refetch } = api.performance.qcStandards.useGetQCStandards({})
    const { mutate: postStandard, isPending: insertIsPending } = api.performance.qcStandards.usePostQCStandard()
    const { mutate: putStandard, isPending: updateIsPending } = api.performance.qcStandards.usePutQCStandard()
    const { mutate: putConditionApplications, isPending: linkIsPending } = api.performance.qcStandards.usePutQCStandardConditionApplications()
    const { mutate: deleteStandard } = api.performance.qcStandards.useDeleteQCStandard()

    const isPending = insertIsPending || updateIsPending || linkIsPending

    const handleSuccess = (message) => {
        queryClient.invalidateQueries({ queryKey: ["getQCStandards"] })
        queryClient.invalidateQueries({ queryKey: ["getQCStandardByTag"] })
        setDialogProps({ isOpen: false, editMode: false, standard: null })
        setForm(EMPTY_FORM)
        setCATags([])
        setAlertProps({ isOpen: true, message, intent: "success" })
        refetch()
    }

    const handleError = (error) => {
        const detail = _.get(error, "response.data.detail", null) || _.get(error, "message", "Unknown error")
        setAlertProps({ isOpen: true, message: `Operation failed: ${detail}`, intent: "danger" })
    }

    const openCreateDialog = () => {
        setForm(EMPTY_FORM)
        setCATags([])
        setDialogProps({ isOpen: true, editMode: false, standard: null })
    }

    const openEditDialog = (standard) => {
        setForm({
            name: standard.name,
            vendor: standard.vendor,
            description: standard.description || "",
            prefix: standard.prefix || ""
        })
        setCATags(standard.condition_application_tags || [])
        setDialogProps({ isOpen: true, editMode: true, standard })
    }

    const handleSelectConditionApplication = (ca_tag) => {
        setCATags((prev) => prev.includes(ca_tag) ? prev.filter((tag) => tag !== ca_tag) : [...prev, ca_tag])
    }

    const handleSubmit = () => {
        if (dialogProps.editMode) {
            const tag = dialogProps.standard.tag
            putStandard({
                tag,
                description: form.description === "" ? null : form.description,
                prefix: form.prefix === "" ? null : form.prefix
            }, {
                onSuccess: () => {
                    putConditionApplications({ tag, condition_application_tags: caTags }, {
                        onSuccess: () => handleSuccess("QC standard updated."),
                        onError: handleError
                    })
                },
                onError: handleError
            })
        } else {
            postStandard({
                name: form.name,
                vendor: form.vendor,
                description: form.description || undefined,
                prefix: form.prefix || undefined
            }, {
                onSuccess: (tag) => {
                    if (caTags.length > 0) {
                        putConditionApplications({ tag, condition_application_tags: caTags }, {
                            onSuccess: () => handleSuccess(`QC standard created with tag ${tag}.`),
                            onError: handleError
                        })
                    } else {
                        handleSuccess(`QC standard created with tag ${tag}.`)
                    }
                },
                onError: handleError
            })
        }
    }

    const handleDelete = (standard) => {
        if (!window.confirm(`Delete the QC standard "${standard.name}" (${standard.vendor})?\n\nA standard can only be deleted if no QC run is linked to it.`)) return
        deleteStandard({ tag: standard.tag }, {
            onSuccess: () => handleSuccess("QC standard deleted."),
            onError: handleError
        })
    }

    const submitDisabled = isPending || (dialogProps.editMode ? false : (form.name.trim() === "" || form.vendor.trim() === ""))

    return <div className="div--expand padding--medium flex-column--full-height container--scroll-y-hide-x">
        <Alert isOpen={alertProps.isOpen} intent={alertProps.intent} confirmButtonText="OK"
            onClose={() => setAlertProps({ isOpen: false, message: "", intent: "success" })}>
            <p>{alertProps.message}</p>
        </Alert>

        <div className="flex justify-between center-items">
            <h3 className="margin--none">QC Standards</h3>
            {isCurator ? <Button icon="plus" intent="primary" small text="Add QC Standard" onClick={openCreateDialog} /> : null}
        </div>
        <p className="font-size--smallest">
            QC standards describe the sample (e.g. a HeLa digest or BSA) that QC runs are generated from.
            The tag is calculated as a hash of name and vendor; the prefix (e.g. Digest-QC, MS-QC) is intended
            for the tags of potential runs. Linked condition applications are copied to every new QC run of the standard.
        </p>
        {!isCurator ? <RestrictedAreaCallout nounPlural="QC standards" operations="creating, editing, linking and deleting QC standards" /> : null}

        <HTMLTable striped interactive className="margin-top--medium" style={{ width: "100%" }}>
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Vendor</th>
                    <th>Prefix</th>
                    <th>Description</th>
                    <th>Condition Applications</th>
                    <th>Tag</th>
                    {isCurator ? <th>Actions</th> : null}
                </tr>
            </thead>
            <tbody>
                {_.isArray(standards) ? standards.map((standard) => (
                    <tr key={standard.tag}>
                        <td>{standard.name}</td>
                        <td>{standard.vendor}</td>
                        <td>{standard.prefix || "—"}</td>
                        <td>{standard.description || "—"}</td>
                        <td>
                            {_.isArray(standard.condition_application_tags) && standard.condition_application_tags.length > 0 ?
                                standard.condition_application_tags.map((ca_tag) => <ConditionApplicationsView key={ca_tag} tag={ca_tag} show_attribute={true} />) :
                                "—"}
                        </td>
                        <td><span title={standard.tag} className="font-size--smallest">{standard.tag.slice(0, 12)}…</span></td>
                        {isCurator ? <td>
                            <Button icon="edit" minimal small onClick={() => openEditDialog(standard)} />
                            <Button icon="trash" minimal small intent="danger" onClick={() => handleDelete(standard)} />
                        </td> : null}
                    </tr>
                )) : null}
                {!isLoading && _.isArray(standards) && standards.length === 0 ?
                    <tr><td colSpan={isCurator ? 7 : 6}>No QC standards defined yet.</td></tr> : null}
            </tbody>
        </HTMLTable>
        {isLoading ? <p>Loading QC standards…</p> : null}

        <Dialog style={{ width: "min(750px,70vw)" }} isOpen={dialogProps.isOpen}
            onClose={() => setDialogProps({ isOpen: false, editMode: false, standard: null })}
            title={dialogProps.editMode ? "Edit QC Standard" : "Add QC Standard"}
            canOutsideClickClose={false} canEscapeKeyClose={true}>
            <DialogBody>
                {dialogProps.editMode ?
                    <CalloutLike label="Name / Vendor (identity, immutable)" value={`${form.name} (${form.vendor})`} /> : null}
                {!dialogProps.editMode ?
                    <div className="flex gap--medium">
                        <FormGroup label="Name" labelFor="qc-standard-name" style={{ flex: 1 }}>
                            <InputGroup id="qc-standard-name" placeholder="e.g. HeLa digest" value={form.name}
                                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} />
                        </FormGroup>
                        <FormGroup label="Vendor" labelFor="qc-standard-vendor" style={{ flex: 1 }}>
                            <InputGroup id="qc-standard-vendor" placeholder="e.g. Thermo" value={form.vendor}
                                onChange={(e) => setForm((prev) => ({ ...prev, vendor: e.target.value }))} />
                        </FormGroup>
                    </div> : null}
                <FormGroup label="Prefix" labelFor="qc-standard-prefix"
                    helperText="Prefix for potential QC runs generated from this standard, e.g. Digest-QC or MS-QC.">
                    <InputGroup id="qc-standard-prefix" placeholder="e.g. Digest-QC" value={form.prefix}
                        onChange={(e) => setForm((prev) => ({ ...prev, prefix: e.target.value }))} />
                </FormGroup>
                <FormGroup label="Description" labelFor="qc-standard-description">
                    <TextArea id="qc-standard-description" fill rows={3} placeholder="Free description text of the standard."
                        value={form.description}
                        onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))} />
                </FormGroup>
                <FormGroup label="Condition Applications"
                    helperText="Linked condition applications (e.g. column, gradient) are copied to every new QC run of this standard. Create or edit condition applications via their attributes elsewhere (e.g. modular procedures); here you only link existing ones.">
                    <ConditionApplicationInput selected_ca_tags={caTags} onSelect={handleSelectConditionApplication}
                        samples_only={false} placeholder="Search condition applications to link." />
                </FormGroup>
                {caTags.length > 0 ?
                    <div className="flex flex-column gap--small margin-top--small">
                        {caTags.map((ca_tag) => <ConditionApplicationsView key={ca_tag} tag={ca_tag} show_attribute={true} />)}
                    </div> : null}
            </DialogBody>
            <DialogFooter minimal>
                <div className="flex gap--small">
                    <Button text={dialogProps.editMode ? "Save" : "Create"} intent="primary"
                        loading={isPending} disabled={submitDisabled} onClick={handleSubmit} />
                    <Button text="Cancel" disabled={isPending}
                        onClick={() => setDialogProps({ isOpen: false, editMode: false, standard: null })} />
                </div>
            </DialogFooter>
        </Dialog>
    </div>
}

function CalloutLike({ label, value }) {
    return <FormGroup label={label}>
        <p className="font-size--smallest">{value}</p>
    </FormGroup>
}
