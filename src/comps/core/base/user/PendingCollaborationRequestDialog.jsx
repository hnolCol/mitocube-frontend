import { useEffect, useRef, useState } from "react"
import PropTypes from "prop-types"
import _ from "lodash"
import { Dialog, DialogBody, DialogFooter, Button } from "@blueprintjs/core"
import { api } from "@/api"
import { useIncomingPendingCollaborationRequests, PendingCollaborationRequestsList } from "@/comps/submission/view/PendingCollaborationRequests"

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend

PendingCollaborationRequestDialog.propTypes = {
    userRole: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
}

/**
 * @description Dialog that shows pending collaboration requests once after login
 * if the logged-in user can approve them (submission owner, head (PI) of the
 * owner's research group or curator). Group curators without PI status cannot
 * approve/deny (backend 403), so they never see this popup - they see the requests
 * read-only in the sharing dialog instead. Only requests on submissions of the
 * current user or their headed research groups are considered; requests filed by
 * group members on submissions of other groups are only listed in the share dialog.
 */
export function PendingCollaborationRequestDialog({ userRole }) {
    const [isOpen, setIsOpen] = useState(false)
    const hasShown = useRef(false)
    const { data: pendingRequests, isLoading, isSuccess, isError } = useIncomingPendingCollaborationRequests(
        { staleTime: 0, retry: false }
    )
    const { data: isHead, isLoading: headIsLoading } = api.researchgroups.useGetMyIsHead(
        {}, { staleTime: 300000, retry: false }
    )
    // deciding collaboration requests requires being the owner, a head (PI) or a curator
    const canDecide = isHead === true || (_.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= CURATOR_ROLE)
    useEffect(() => {
        if (!hasShown.current && canDecide && isSuccess && !isError && _.isArray(pendingRequests) && pendingRequests.length > 0) {
            hasShown.current = true
            setIsOpen(true)
        }
    }, [canDecide, isSuccess, isError, pendingRequests])
    if (isLoading || headIsLoading || !canDecide || isError || !_.isArray(pendingRequests) || pendingRequests.length === 0) return null
    return <Dialog
        isOpen={isOpen}
        title="Pending collaboration requests"
        isCloseButtonShown={false}
        canOutsideClickClose={false}
        style={{ width: "40vw" }}>
        <DialogBody>
            <p className="font-size--small">
                Users requested to collaborate on the following submissions you own or that belong to your research group.
                Please approve or deny the requests.
            </p>
            <PendingCollaborationRequestsList isDialogTitle={true} />
        </DialogBody>
        <DialogFooter actions={<Button text="Later" onClick={() => setIsOpen(false)} />} />
    </Dialog>
}