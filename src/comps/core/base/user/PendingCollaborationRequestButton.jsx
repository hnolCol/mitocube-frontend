import { useState } from "react"
import _ from "lodash"
import { Button, Dialog, DialogBody, DialogFooter } from "@blueprintjs/core"
import { useIncomingPendingCollaborationRequests, PendingCollaborationRequestsList } from "@/comps/submission/view/PendingCollaborationRequests"

/**
 * @description Button for the topbar that indicates the number of pending collaboration
 * requests on the users own submissions or the submissions of the research groups they head
 * (PI) that the current user can approve or deny, and opens a dialog with the requests on
 * click. Requests filed by group members on submissions of other groups are not counted here;
 * they are only listed in the Pending requests tab of the share dialog.
 * Renders nothing if there are no pending requests.
 * @returns {JSX.Element|null} The pending collaboration requests button with dialog.
 */
export function PendingCollaborationRequestButton() {
    const [isOpen, setIsOpen] = useState(false)
    const { data: pendingRequests, isLoading, isError } = useIncomingPendingCollaborationRequests(
        { staleTime: 60000, retry: false }
    )
    if (isLoading || isError || !_.isArray(pendingRequests) || pendingRequests.length === 0) return null
    return <>
        <div className="flex flex-column justify-center margin--little">
            <Button
                minimal={true}
                small={true}
                intent="warning"
                icon="people"
                text={`Pending collaboration requests (${pendingRequests.length})`}
                onClick={() => setIsOpen(true)} />
        </div>
        <Dialog
            isOpen={isOpen}
            title="Pending collaboration requests"
            onClose={() => setIsOpen(false)}
            style={{ width: "40vw" }}>
            <DialogBody>
                <p className="font-size--small">
                    Users requested to collaborate on the following submissions you own or that belong to your research group.
                    On approval they are added as collaborators and can access the submission. Please approve or deny the requests.
                </p>
                <PendingCollaborationRequestsList isDialogTitle={true} />
            </DialogBody>
            <DialogFooter actions={<Button text="Close" onClick={() => setIsOpen(false)} />} />
        </Dialog>
    </>
}