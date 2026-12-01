import { useState } from "react"
import PropTypes from "prop-types"
import _ from "lodash"
import { Dialog, DialogBody, DialogFooter, Button, Spinner } from "@blueprintjs/core"
import { useQueryClient } from "@tanstack/react-query"
import TooltipButton from "@/comps/core/base/buttons/TooltipButton"
import { api } from "@/api"
import { UserFullName } from "@/comps/core/input/api/UserInput"

ViewersButton.propTypes = {
    submission_tag: PropTypes.string.isRequired
}

/**
 * @description Eye button for the submission overview quick access bar that opens a dialog
 * listing the read-only viewers of the submission (users that got access via an approved
 * explore access request). The creator, a head (PI) of the creator's research group or a
 * curator can remove the access here (backend enforced).
 * @param {Object} props
 * @param {String} props.submission_tag Submission tag
 * @returns {JSX.Element} The viewers button with dialog.
 */
export function ViewersButton({ submission_tag }) {
    const [isOpen, setIsOpen] = useState(false)
    const queryClient = useQueryClient()
    const { data: viewer_tags, isLoading } = api.submissions.users.useGetSubmissionViewers(
        { tag: submission_tag }, { enabled: isOpen && _.isString(submission_tag), staleTime: 30000, retry: false }
    )
    const { mutate: remove, isPending } = api.submissions.users.useDeleteSubmissionCollaborator({
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["getSubmissionViewers"] })
            queryClient.invalidateQueries({ queryKey: ["getSubmissionUsers"] })
        }
    })
    return <>
        <TooltipButton
            icon="eye-open"
            content="Viewers (read-only access) of this submission"
            onClick={() => setIsOpen(true)} />
        <Dialog
            isOpen={isOpen}
            title="Viewers (read-only)"
            onClose={() => setIsOpen(false)}
            style={{ width: "40vw" }}>
            <DialogBody>
                <p className="font-size--small">
                    Users outside the research group that got read-only access through an approved
                    explore access request. They can view but not edit this submission and are not
                    notified about state changes.
                </p>
                {isLoading ? <div className="flex center-items padding--medium"><Spinner size={20} /></div> :
                    !_.isArray(viewer_tags) || viewer_tags.length === 0 ?
                        <div className="padding--little font-size--small">No viewers for this submission.</div> :
                        <div className="flex flex-column">
                            {viewer_tags.map(tag => (
                                <div key={tag} className="flex justify-between align-center margin--little padding--little bg--lightgrey div--round">
                                    <UserFullName tag={tag} />
                                    <Button
                                        small={true}
                                        intent="danger"
                                        text="Remove access"
                                        loading={isPending}
                                        onClick={() => remove({ tag: submission_tag, user_tag: tag })} />
                                </div>
                            ))}
                        </div>}
            </DialogBody>
            <DialogFooter actions={<Button text="Close" onClick={() => setIsOpen(false)} />} />
        </Dialog>
    </>
}