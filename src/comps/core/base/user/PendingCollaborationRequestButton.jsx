import PropTypes from "prop-types"
import { api } from "@/api"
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

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend

PendingCollaborationRequestButton.propTypes = {
    userRole: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
}

export function PendingCollaborationRequestButton({ userRole }) {
    const [isOpen, setIsOpen] = useState(false)
    const { data: pendingRequests, isLoading, isError } = useIncomingPendingCollaborationRequests(
        { staleTime: 60000, retry: false }
    )
    const { data: isHead, isLoading: headIsLoading } = api.researchgroups.useGetMyIsHead(
        {}, { staleTime: 300000, retry: false }
    )
    // deciding collaboration requests requires being the owner, a head (PI) of the owners
    // group or at least curator; group curators without PI status see them read-only in the
    // Share dialog instead
    const role = _.toNumber(userRole)
    const canDecide = isHead === true || (_.isFinite(role) && role >= CURATOR_ROLE)
    if (isLoading || headIsLoading || isError || !canDecide) return null
    if (!_.isArray(pendingRequests) || pendingRequests.length === 0) return null
    // ...rest unchanged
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