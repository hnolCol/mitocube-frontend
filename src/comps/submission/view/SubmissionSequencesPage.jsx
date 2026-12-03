import { useState } from "react"
import { useParams } from "react-router"
import { Alert, Button, FormGroup, InputGroup, Intent, TextArea } from "@blueprintjs/core"
import _ from "lodash"
import { api } from "@/api"
import { isValidSequence, normalizeSequence } from "@/comps/submission/new/panels/Sequences"

/**
 * @description Sequences tab of the submission pages. Shows the sequences that are not
 * part of the proteome (e.g. a transgene without a UniProt entry) and were attached to
 * the submission via HAS_SEQUENCE. The existing sequences are shown at the top; the
 * form to add another sequence is hidden behind a button and only available to the
 * creator of the submission and curators (matching the backend permissions).
 * @returns {JSX.Element} The sequences of the submission.
 */
export function SubmissionSequencesPage() {

    const { tag } = useParams()
    const enabled = _.isString(tag) && tag.length > 0
    const queryOptions = { enabled, staleTime: 60000 }
    const { data: sequences, isLoading, isError, refetch } = api.submissions.sequences.useGetSubmissionSequences({ tag }, queryOptions)
    const { data: permissions } = api.submissions.permissions.useGetSubmissionPermissionsByTag({ tag }, queryOptions)
    const { mutate: postSequences, isLoading: isPosting } = api.submissions.sequences.usePostSubmissionSequences()
    const { mutate: patchSequenceName } = api.submissions.sequences.usePatchSubmissionSequenceName()
    const { mutate: deleteSequence } = api.submissions.sequences.useDeleteSubmissionSequence()

    // only the creator of the submission and curators may alter the sequences
    const canEdit = permissions?.edit === true
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [newName, setNewName] = useState("")
    const [newSequence, setNewSequence] = useState("")
    const [alertProps, setAlertProps] = useState({ isOpen: false, children: <div></div> })

    const newSequenceInvalid = _.isString(newSequence) && newSequence.trim().length > 0 && !isValidSequence(newSequence)

    const addSequence = () => {
        if (!isValidSequence(newSequence)) {
            setAlertProps({
                isOpen: true,
                intent: Intent.DANGER,
                children: <div><h3>Invalid sequence</h3><p>Only amino acid characters (single letter code) are allowed and the sequence must have at least 5 amino acids.</p></div>
            })
            return
        }
        const name = _.isString(newName) && newName.trim().length > 0 ? newName.trim() : null
        postSequences({ tag, sequences: [{ name, sequence: normalizeSequence(newSequence) }] }, {
            onSuccess: () => {
                setNewName("")
                setNewSequence("")
                setIsAddOpen(false)
                refetch()
            },
            onError: (error) => {
                setAlertProps({
                    isOpen: true,
                    intent: Intent.DANGER,
                    children: <div><h3>Error</h3><p>The sequence could not be added.</p><p>{_.get(error, ["response", "data", "detail"], "")}</p></div>
                })
            }
        })
    }

    const removeSequence = (sequence_tag) => {
        deleteSequence({ tag, sequence_tag }, { onSuccess: () => refetch() })
    }

    const renameSequence = (sequence_tag, name) => {
        patchSequenceName({ tag, sequence_tag, name: _.isString(name) ? name : "" }, { onSuccess: () => refetch() })
    }

    return <div className="padding--medium">
        <h3>Sequences</h3>
        <p>Sequences that are not part of the proteome, for example a transgene without a UniProt entry in the selected proteome or a human protein in a mouse background proteome.</p>
        {isLoading ? null : null}
        {isError ? <p>Sequences could not be loaded.</p> : null}
        {_.isArray(sequences) && sequences.length > 0 ?
            <div className="margin-top--little">
                {sequences.map(sequence => <SequenceEntry key={sequence.tag} {...sequence} canEdit={canEdit} onRemove={removeSequence} onRename={renameSequence} />)}
            </div>
            : (!isLoading && !isError ? <p>No sequences defined for this submission.</p> : null)}
        {canEdit ? (
            isAddOpen ? (
                <div className="bg--lightgrey padding--medium div--round margin-top--little" style={{ maxWidth: "40vw" }}>
                    <FormGroup inline={false} label="Name (optional)">
                        <InputGroup placeholder="e.g. transgene GFP" value={newName} onChange={(event) => setNewName(event.target.value)} />
                    </FormGroup>
                    <FormGroup inline={false}
                        helperText={newSequenceInvalid ? "Only amino acid characters are allowed." : "Paste the amino acid sequence (single letter code)."}
                        intent={newSequenceInvalid ? Intent.DANGER : Intent.NONE}>
                        <TextArea style={{ width: "100%" }} rows={5} placeholder="MVKQVA..."
                            value={newSequence} onChange={(event) => setNewSequence(event.target.value)} />
                    </FormGroup>
                    <div className="flex" style={{ columnGap: "0.5rem" }}>
                        <Button text="Add sequence" icon="plus" intent="primary" loading={isPosting} disabled={!isValidSequence(newSequence)} onClick={addSequence} />
                        <Button text="Cancel" onClick={() => setIsAddOpen(false)} />
                    </div>
                </div>
            ) : (
                <Button className="margin-top--little" text="Add sequence" icon="plus" intent="primary" onClick={() => setIsAddOpen(true)} />
            )
        ) : null}
        <Alert style={{ minWidth: "min(60vw,600px)" }} canEscapeKeyCancel={true} canOutsideClickCancel={true}
            onConfirm={() => setAlertProps(prevValues => ({ ...prevValues, isOpen: false }))}
            onClose={() => setAlertProps(prevValues => ({ ...prevValues, isOpen: false }))} {...alertProps} />
    </div>
}

function SequenceEntry({ tag, name = null, sequence = "", length = 0, canEdit = false, onRemove, onRename }) {
    const [nameValue, setNameValue] = useState(_.isString(name) ? name : "")
    return <div className="bg--lightgrey padding--medium div--round margin-top--little" style={{ maxWidth: "40vw" }}>
        <div className="flex" style={{ columnGap: "0.5rem" }}>
            {canEdit ? (
                <InputGroup placeholder="Name" style={{ flexGrow: 1 }} value={nameValue}
                    onChange={(event) => setNameValue(event.target.value)}
                    onBlur={() => { if (nameValue !== (name ?? "")) onRename(tag, nameValue) }} />
            ) : (
                <strong>{_.isString(name) && name.length > 0 ? name : tag}</strong>
            )}
            <span>{length} aa</span>
            {canEdit ? <Button icon="minus" small={true} intent="danger" onClick={() => onRemove(tag)} /> : null}
        </div>
        <p style={{ wordWrap: "break-word", fontFamily: "monospace", marginTop: "0.5rem" }}>{sequence}</p>
    </div>
}
