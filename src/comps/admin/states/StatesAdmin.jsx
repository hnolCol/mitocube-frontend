import _ from "lodash"
import { useState } from "react"
import { api } from "@/api"
import { RestrictedAreaCallout } from "../../core/base/callouts/RestrictedAreaCallout"
import { StateSection } from "./StateSection"
import { AddStateDialog } from "./AddStateDialog"

const ADMIN_ROLE = 4 // must match UserRolesEnum.ADMIN in the backend; only admins may add, rename, recolor or delete states

/**
 * @description Admin overview of the submission states and the sample processing
 * states. Only admins can add states, change names and colors or delete unused
 * states; the state tag itself is immutable. Everyone else can view the states.
 * The two stacked sections are rendered as tables inside a scrollable container.
 * @param {Object} props
 * @param {Number} props.userRole - The role of the signed in user.
 * @returns {JSX.Element} The stacked state management view.
 */
export function StatesAdmin({ userRole }) {

    const isAdmin = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= ADMIN_ROLE

    const [dialogProps, setDialogProps] = useState({ isOpen: false, kind: "submission" })

    const { data: submissionStates, isLoading: isLoadingSubmissionStates, refetch: refetchSubmissionStates } =
        api.states.useGetSubmissionStates()
    const { data: processingStates, isLoading: isLoadingProcessingStates, refetch: refetchProcessingStates } =
        api.states.useGetProcessingStates()

    const handleDialogClose = (kind, updated = false) => {
        setDialogProps({ isOpen: false, kind })
        if (updated && kind === "submission") refetchSubmissionStates()
        if (updated && kind === "processing") refetchProcessingStates()
    }

    return (
        <div className="flex flex-column container--scroll-y-hide-x padding--medium gap--medium-small" style={{ height: "100%" }}>
            <h3 className="margin--none">State</h3>
            {!isAdmin ? <RestrictedAreaCallout nounPlural="States" operations="adding, renaming, recoloring and deleting states" /> : null}
            <StateSection
                header="Submission State"
                description="States of the submissions. The tag is immutable; names and colors can be changed by admins. States that are connected to a submission can not be deleted."
                kind="submission"
                states={_.isArray(submissionStates) ? submissionStates : []}
                isLoading={isLoadingSubmissionStates}
                isAdmin={isAdmin}
                onAdd={() => setDialogProps({ isOpen: true, kind: "submission" })}
                onUpdated={refetchSubmissionStates}
            />
            <StateSection
                header="Processing State"
                description="Processing states of the samples. The tag is immutable; names and colors can be changed by admins. States that are connected to a sample can not be deleted."
                kind="processing"
                states={_.isArray(processingStates) ? processingStates : []}
                isLoading={isLoadingProcessingStates}
                isAdmin={isAdmin}
                onAdd={() => setDialogProps({ isOpen: true, kind: "processing" })}
                onUpdated={refetchProcessingStates}
            />
            {dialogProps.isOpen ? (
                <AddStateDialog
                    kind={dialogProps.kind}
                    onClose={(updated) => handleDialogClose(dialogProps.kind, updated)}
                />
            ) : null}
        </div>
    )
}
