import PropTypes from "prop-types"
import _ from "lodash"
import { useState } from "react"
import { Button, Spinner, Tag } from "@blueprintjs/core"
import { useQueryClient } from "@tanstack/react-query"
import moment from "moment"
import { api } from "@/api"
import { UserFullName, UserInput } from "@/comps/core/input/api/UserInput"
import { ResearchGroupTitle } from "@/comps/core/input/api/ResearchGroupInput"

CollaborationRequestRow.propTypes = {
    request: PropTypes.object.isRequired,
    onInvalidate: PropTypes.func
}

/**
 * @description One access request row in the submission access requests panel, with
 * approve/deny actions (only for users that can approve; backend enforced). On approval
 * the requester becomes a read-only viewer of the submission.
 * @param {Object} props
 * @param {Object} props.request Access request data
 * @param {Function} props.onInvalidate Callback to invalidate the request queries
 * @returns {JSX.Element} The access request row.
 */
function CollaborationRequestRow({ request, onInvalidate }) {
    const { mutate: approve, isPending: isApproving } = api.collaborations.usePostApproveCollaborationRequest({ onSuccess: onInvalidate, onError: onInvalidate })
    const { mutate: deny, isPending: isDenying } = api.collaborations.usePostDenyCollaborationRequest({ onSuccess: onInvalidate, onError: onInvalidate })
    const isWorking = isApproving || isDenying
    const status = _.isString(request.status) && request.status.length > 0 ? request.status : "pending"
    return <div className="flex justify-between align-center margin--little padding--little bg--lightgrey div--round">
        <div className="flex flex-column">
            {_.isString(request.requested_by) ? <div className="font-size--smallest"><UserFullName tag={request.requested_by} /></div> : null}
            {_.isString(request.requested_for_group_tag) ?
                <div className="font-size--smallest">for <ResearchGroupTitle tag={request.requested_for_group_tag} /></div> : null}
            {_.isString(request.message) && request.message.length > 0 ?
                <div className="font-size--smallest">{_.truncate(request.message, { length: 120 })}</div> : null}
            {_.isNumber(request.created_at) ?
                <div className="font-size--smallest">{moment.unix(request.created_at / 1000).format("YYYY-MM-DD")}</div> : null}
        </div>
        {status === "pending" ?
            <div className="flex">
                <Button small={true} intent="primary" text="Approve" loading={isWorking} onClick={() => approve({ request_tag: request.tag })} />
                <Button small={true} intent="danger" text="Deny" className="margin-left--little" loading={isWorking} onClick={() => deny({ request_tag: request.tag })} />
            </div>
            : <Tag minimal={true} round={true} intent={status === "approved" ? "success" : "danger"}>
                {status === "approved" ? "Approved" : "Denied"}
            </Tag>}
    </div>
}

CollaboratorRow.propTypes = {
    submission_tag: PropTypes.string.isRequired,
    user_tag: PropTypes.string.isRequired,
    onInvalidate: PropTypes.func
}

/**
 * @description One user row (collaborator or viewer) in the submission access section, with
 * a remove action to revoke the access (only for users allowed to remove; the backend
 * enforces creator, head (PI) of the creators research group or curator).
 * @param {Object} props
 * @param {String} props.submission_tag Submission tag
 * @param {String} props.user_tag The user tag
 * @param {Function} props.onInvalidate Callback to invalidate the queries
 * @returns {JSX.Element} The access row.
 */
function CollaboratorRow({ submission_tag, user_tag, onInvalidate }) {
    const { mutate: remove, isPending } = api.submissions.users.useDeleteSubmissionCollaborator({ onSuccess: onInvalidate })
    return <div className="flex justify-between align-center margin--little padding--little bg--lightgrey div--round">
        <UserFullName tag={user_tag} />
        <Button
            small={true}
            intent="danger"
            text="Remove access"
            loading={isPending}
            onClick={() => remove({ tag: submission_tag, user_tag })} />
    </div>
}

CollaborationRequests.propTypes = {
    submission_tag: PropTypes.string.isRequired
}

/**
 * @description Shows the access requests of a submission (pending and already decided
 * ones) and allows the submission owner, a head (PI) of the owner's research group or
 * a curator to approve or deny pending requests. On approval the requesting user (or
 * all members of the requested research group) becomes a read-only viewer. Below the
 * requests, collaborators can be added by the creator/curator and both collaborators
 * and viewers are listed with a remove-access action (backend enforced).
 * @param {Object} props
 * @param {String} props.submission_tag Submission tag
 * @returns {JSX.Element} The submission access requests panel.
 */
export function CollaborationRequests({ submission_tag }) {
    const queryClient = useQueryClient()
    const [newCollaborator, setNewCollaborator] = useState(null)
    const { data: requests, isLoading, isError } = api.collaborations.useGetSubmissionCollaborationRequests(
        { submission_tag }, { enabled: _.isString(submission_tag), staleTime: 30000, retry: false }
    )
    const { data: collaborator_tags, isLoading: isLoadingCollaborators } = api.submissions.users.useGetSubmissionCollaborators(
        { tag: submission_tag }, { enabled: _.isString(submission_tag), staleTime: 30000, retry: false }
    )
    const { data: viewer_tags, isLoading: isLoadingViewers } = api.submissions.users.useGetSubmissionViewers(
        { tag: submission_tag }, { enabled: _.isString(submission_tag), staleTime: 30000, retry: false }
    )
    const { mutate: addCollaborators, isPending: isAdding } = api.submissions.users.useSetSubmissionCollaborators({ onSuccess: invalidate })
    function invalidate() {
        queryClient.invalidateQueries({ queryKey: ["getSubmissionCollaborationRequests"] })
        queryClient.invalidateQueries({ queryKey: ["getPendingCollaborationRequests"] })
        queryClient.invalidateQueries({ queryKey: ["getSubmissionCollaborators"] })
        queryClient.invalidateQueries({ queryKey: ["getSubmissionViewers"] })
        queryClient.invalidateQueries({ queryKey: ["getSubmissionUsers"] })
        queryClient.invalidateQueries({ queryKey: ["getMySharedSubmissionsOverview"] })
    }
    const handleAddCollaborator = () => {
        if (!_.isString(newCollaborator)) return
        addCollaborators(
            { tag: submission_tag, collaborators: [...(collaborator_tags || []), newCollaborator], replace: false },
            { onSuccess: () => setNewCollaborator(null) }
        )
    }
    return <div className="container--shadow padding--little margin-top--little" style={{ maxWidth: "min(50vw,800px)", minWidth: "max(20vw,600px)" }}>
        <h3>Access Requests</h3>
        <p className="font-size--small">
            Users without access to this submission can request read-only access from the explore
            view. On approval the requesting user (or all members of the requested research group)
            becomes a viewer with read-only access. Depending on the backend setting, the request
            must also be approved by the head (PI) of the requesting user's research group.
        </p>
        {isLoading ? <div className="flex center-items padding--medium"><Spinner size={20} /></div> :
            isError || !_.isArray(requests) || requests.length === 0 ?
                <div className="padding--little font-size--small">No access requests for this submission.</div> :
                <div className="flex flex-column">
                    {requests.map((request, idx) => <CollaborationRequestRow
                        key={`${request.tag}-${idx}`}
                        request={request}
                        onInvalidate={invalidate} />)}
                </div>}
        <h3>Collaborators</h3>
        <p className="font-size--small">
            Collaborators get read-only access and are informed about the state of this submission.
            Only the creator or a curator can add them here (backend enforced).
        </p>
        <div className="flex align-center margin--little" style={{ gap: "0.4rem" }}>
            <div style={{ flex: 1 }}>
                <UserInput
                    selected_users={_.isString(newCollaborator) ? [newCollaborator] : []}
                    onUserSelect={(key, user) => setNewCollaborator(user)}
                    isRequired={false}
                    showLabel={false}
                    placeholder="Select user to add as collaborator" />
            </div>
            <Button
                small={true}
                intent="primary"
                text="Add collaborator"
                loading={isAdding}
                disabled={!_.isString(newCollaborator)}
                onClick={handleAddCollaborator} />
        </div>
        {isLoadingCollaborators ? <div className="flex center-items padding--medium"><Spinner size={20} /></div> :
            !_.isArray(collaborator_tags) || collaborator_tags.length === 0 ?
                <div className="padding--little font-size--small">No collaborators for this submission.</div> :
                <div className="flex flex-column">
                    {collaborator_tags.map(tag => <CollaboratorRow
                        key={tag}
                        submission_tag={submission_tag}
                        user_tag={tag}
                        onInvalidate={invalidate} />)}
                </div>}
        <h3>Viewers (read-only, via explore request)</h3>
        <p className="font-size--small">
            Users that got read-only access through an approved explore access request. The creator,
            the head (PI) of the creators research group and curators can remove the access here.
        </p>
        {isLoadingViewers ? <div className="flex center-items padding--medium"><Spinner size={20} /></div> :
            !_.isArray(viewer_tags) || viewer_tags.length === 0 ?
                <div className="padding--little font-size--small">No viewers for this submission.</div> :
                <div className="flex flex-column">
                    {viewer_tags.map(tag => <CollaboratorRow
                        key={tag}
                        submission_tag={submission_tag}
                        user_tag={tag}
                        onInvalidate={invalidate} />)}
                </div>}
    </div>
}