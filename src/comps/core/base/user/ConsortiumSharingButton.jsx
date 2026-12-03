import { useState } from "react"
import PropTypes from "prop-types"
import _ from "lodash"
import { Button, Callout, Dialog, DialogBody, DialogFooter, SegmentedControl, Spinner, Switch, Tab, Tabs, Tag } from "@blueprintjs/core"
import { useQueryClient } from "@tanstack/react-query"
import moment from "moment"
import { api } from "@/api"
import { ConsortiumText } from "@/comps/submission/view/ConsortiumText"
import { SubmissionLink } from "@/comps/core/links/Submission"
import { ResearchGroupTitle } from "@/comps/core/input/api/ResearchGroupInput"
import { UserFullName } from "@/comps/core/input/api/UserInput"
import { CollaborationPermissionsFlow } from "@/comps/core/base/user/CollaborationPermissionsFlow"
import { AddButton } from "@/comps/core/base/buttons/AddButton"
import { RemoveButton } from "@/comps/core/base/buttons/RemoveButton"
import { PendingConsortiumShareRequestsList } from "@/comps/submission/view/PendingConsortiumShareRequests"

const GROUP_CURATOR_ROLE = 2 // must match UserRolesEnum.GROUP_CURATOR in the backend
const PI_ROLE_THRESHOLD = 3 // curators and admins are >= 3; actual PI status is checked separately via isHead

ConsortiumSharingTermsExplanation.propTypes = { isMemberWarning: PropTypes.bool }

/**
 * @description Short explanation of what agreeing and disagreeing to the consortium share
 * terms means for the members of the research group.
 * @param {Object} props
 * @param {Boolean} [props.isMemberWarning=false] True to phrase the explanation for members
 * whose PI has not agreed yet.
 * @returns {JSX.Element} The terms explanation callout.
 */
export function ConsortiumSharingTermsExplanation({ isMemberWarning = false }) {
    return <Callout intent={isMemberWarning ? "warning" : "primary"} title="What agreeing means">
        <div className="font-size--small">
            <b>Agreeing</b> lets the members of your research group request to share submissions
            with the consortium and see the submissions other groups shared with it. Each share
            request of a member still requires your approval as head (PI) before the submission
            becomes accessible to the consortium. Shares that you make yourself as PI are
            effective immediately.
            <br />
            <b>Disagreeing (revoking)</b> removes both abilities immediately and revokes all
            shares of your groups submissions with the consortium: pending share requests are
            stopped and approved shares are removed, so the consortium no longer has access to
            any submission of your group.
        </div>
    </Callout>
}

PendingTermsRow.propTypes = {
    pending: PropTypes.object.isRequired,
    onInvalidate: PropTypes.func
}

/**
 * @description One pending consortium terms agreement row: the consortium and the research
 * group the current user leads (as head/PI), with a button to agree to the consortium terms.
 * @param {Object} props
 * @param {Object} props.pending The pending terms agreement ({ consortium_tag, group_tag })
 * @param {Function} props.onInvalidate Callback to invalidate the terms queries
 * @returns {JSX.Element} The pending terms agreement row.
 */
function PendingTermsRow({ pending, onInvalidate }) {
    const { mutate: agree, isPending } = api.consortiumTerms.useAgreeConsortiumTerms({ onSuccess: onInvalidate })
    return <div className="flex align-center margin--little padding--little bg--lightgrey div--round">
        <div className="flex align-center flex-wrap" style={{ gap: "0.5rem", flex: "1 1 auto", minWidth: 0 }}>
            <ConsortiumText tag={pending.consortium_tag} />
            <span className="font-size--smallest">for</span>
            <ResearchGroupTitle tag={pending.group_tag} />
        </div>
        <Button
            small={true}
            intent="primary"
            text="Agree to terms"
            disabled={isPending}
            style={{ flexShrink: 0 }}
            onClick={() => agree({ consortium_tag: pending.consortium_tag, group_tag: pending.group_tag })} />
    </div>
}

AgreedTermsRow.propTypes = {
    consortium_tag: PropTypes.string.isRequired,
    group_tag: PropTypes.string.isRequired,
    user_tag: PropTypes.string,
    onInvalidate: PropTypes.func
}

/**
 * @description One agreed consortium terms row. The head (PI) of the group can disagree
 * (revoke the agreement); rows are only rendered for groups the current user heads.
 * @param {Object} props
 * @param {String} props.consortium_tag Consortium tag
 * @param {String} props.group_tag Research group tag
 * @param {String} props.user_tag Tag of the current user
 * @param {Function} props.onInvalidate Callback to invalidate the terms queries
 * @returns {JSX.Element|null} The agreed terms row.
 */
function AgreedTermsRow({ consortium_tag, group_tag, user_tag, onInvalidate }) {
    const { data: heads, isLoading } = api.researchgroups.useGetResearchGroupHeads(
        { tag: group_tag }, { staleTime: 300000, retry: false }
    )
    const { mutate: revoke, isPending } = api.consortiumTerms.useRevokeConsortiumTerms({ onSuccess: onInvalidate })
    const isHead = _.isArray(heads) && _.isString(user_tag) && heads.includes(user_tag)
    if (!isLoading && !isHead) return null
    return <div className="flex align-center margin--little padding--little bg--lightgrey div--round">
    <div className="flex align-center flex-wrap" style={{ gap: "0.5rem", flex: "1 1 auto", minWidth: 0 }}>
        <ConsortiumText tag={consortium_tag} />
        <span className="font-size--smallest">for</span>
        <ResearchGroupTitle tag={group_tag} />
    </div>
    {isLoading ? <Spinner size={16} />
        : <Button
            small={true}
            intent="danger"
            text="Disagree (revoke)"
            disabled={isPending}
            style={{ flexShrink: 0, marginLeft: "auto" }}
            onClick={() => revoke({ consortium_tag, group_tag })} />}
</div>
}

AgreedTermsSection.propTypes = {
    consortium_tag: PropTypes.string.isRequired,
    user_tag: PropTypes.string,
    my_group_tags: PropTypes.array,
    onInvalidate: PropTypes.func
}

/**
 * @description The agreed consortium terms of one consortium of the current user, scoped to
 * the research groups the current user heads (is PI of). Other groups agreements are neither
 * shown nor counted; nothing is rendered if none of the users groups agreed.
 * @param {Object} props
 * @param {String} props.consortium_tag Consortium tag
 * @param {String} props.user_tag Tag of the current user
 * @param {Array} [props.my_group_tags] Tags of the research groups the current user heads
 * @param {Function} props.onInvalidate Callback to invalidate the terms queries
 * @returns {JSX.Element|null} The agreed terms section for one consortium.
 */
function AgreedTermsSection({ consortium_tag, user_tag, my_group_tags, onInvalidate }) {
    const { data: group_tags, isLoading, isSuccess } = api.consortiumTerms.useGetConsortiumTermsGroups(
        { tag: consortium_tag }, { enabled: _.isString(consortium_tag), staleTime: 60000 }
    )
    const agreedGroups = isSuccess && _.isArray(group_tags) ? group_tags : []
    const myGroups = _.isArray(my_group_tags) ? my_group_tags : []
    const visibleGroupTags = agreedGroups.filter(group_tag => myGroups.includes(group_tag))
    if (!isLoading && visibleGroupTags.length === 0) return null
    return <div className="margin--little">
        <div className="font-weight--bold font-size--small margin-bottom--little"><ConsortiumText tag={consortium_tag} /></div>
        {isLoading ? <Spinner size={20} /> :
            visibleGroupTags.map(group_tag => <AgreedTermsRow
                key={group_tag}
                consortium_tag={consortium_tag}
                group_tag={group_tag}
                user_tag={user_tag}
                onInvalidate={onInvalidate} />)}
    </div>
}

/**
 * @description The consortium share terms tab: a short explanation of what agreeing and
 * disagreeing results in, the pending terms agreements the current user (as head/PI) can
 * agree to, and the agreed terms of the users own groups per consortium.
 * @param {Object} props
 * @param {String} props.user_tag Tag of the current user
 * @returns {JSX.Element} The terms tab.
 */
function ConsortiumTermsTab({ user_tag }) {
    const queryClient = useQueryClient()
    const { data: pendingTerms, isLoading } = api.consortiumTerms.useGetPendingConsortiumTerms(
        {}, { staleTime: 60000, retry: false }
    )
    const { data: userConsortiums } = api.consortiums.useGetUserConsortiums({}, { staleTime: 300000, retry: false })
    const { data: myHeadedGroupTags } = api.researchgroups.useGetMyHeadedGroups(
        {}, { staleTime: 300000, retry: false }
    )

    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: ["getPendingConsortiumTerms"] })
        queryClient.invalidateQueries({ queryKey: ["getUserConsortiumsWithPendingTerms"] })
        queryClient.invalidateQueries({ queryKey: ["getConsortiumTermsGroups"] })
        queryClient.invalidateQueries({ queryKey: ["getMySharedSubmissionsOverview"] })
    }

    const pending = _.isArray(pendingTerms) ? pendingTerms : []
    const consortiumTags = _.isArray(userConsortiums) ? userConsortiums : []
    const pendingConsortiumTags = new Set(pending.map(entry => _.isString(entry) ? entry : entry.consortium_tag))
    const agreedVisible = consortiumTags.some(consortium_tag => !pendingConsortiumTags.has(consortium_tag))
    return <div className="flex flex-column">
        <ConsortiumSharingTermsExplanation />
        {isLoading ? <Spinner size={20} /> : pending.length > 0 ? <>
            <h5 className="margin-top--little font-weight--bold font-size--large">Pending agreements</h5>
            {pending.map((pendingTermsEntry, idx) => <PendingTermsRow
                key={`${pendingTermsEntry.consortium_tag}-${pendingTermsEntry.group_tag}-${idx}`}
                pending={pendingTermsEntry}
                onInvalidate={invalidate} />)}
        </> : <p className="font-size--small margin-top--little">No pending consortium terms agreements for your research groups.</p>}
        {agreedVisible ? <h5 className="margin-top--little font-weight--bold font-size--large">Agreed terms</h5> : null}
        {consortiumTags.map(consortium_tag => <AgreedTermsSection
            key={consortium_tag}
            consortium_tag={consortium_tag}
            user_tag={user_tag}
            my_group_tags={myHeadedGroupTags}
            onInvalidate={invalidate} />)}
    </div>
}

SharedSubmissionsReportTab.propTypes = {
    canDecide: PropTypes.bool
}

/**
 * @description The general sharing report tab: two sections, Consortiums and Collaboration,
 * each listing the submissions that are actually shared. For heads (PIs) it covers every
 * submission of the user and their group members; for group curators without PI status it
 * is limited to their own submissions. A warning tag marks submissions with pending
 * collaboration requests.
 * @param {Object} props
 * @param {Boolean} [props.canDecide=true] True if the current user is a head (PI) or curator+
 * @returns {JSX.Element} The sharing report tab.
 */
function SharedSubmissionsReportTab({ canDecide = true }) {
    const { data: overview, isLoading, isError } = api.researchgroups.useGetMySharedSubmissionsOverview(
        {}, { staleTime: 30000, retry: false }
    )
    const { data: pendingCollabRequests } = api.collaborations.useGetPendingCollaborationRequests(
        {}, { staleTime: 30000, retry: false }
    )
    if (isLoading) return <div className="flex center-items padding--medium"><Spinner size={20} /></div>
    if (isError || !_.isArray(overview)) return <p className="font-size--small">The sharing report could not be loaded.</p>
    if (overview.length === 0) return <p className="font-size--small">Your groups have no submissions yet.</p>
    const entries = overview.filter(entry => _.isObject(entry) && _.isString(entry.submission_tag))
    const pendingCollabBySubmission = _.countBy(
        (_.isArray(pendingCollabRequests) ? pendingCollabRequests : []).filter(request => _.isObject(request) && _.isString(request.submission_tag)),
        "submission_tag"
    )
    const consortiumEntries = entries.filter(entry =>
        (_.isArray(entry.consortium_tags) && entry.consortium_tags.length > 0)
        || (_.isArray(entry.pending_consortium_tags) && entry.pending_consortium_tags.length > 0))
    const collaborationEntries = entries.filter(entry =>
        (_.isArray(entry.collaborator_tags) && entry.collaborator_tags.length > 0) ||
        (_.isArray(entry.viewer_tags) && entry.viewer_tags.length > 0))
    return <div className="flex flex-column">
                        <Callout intent="primary" icon="info-sign" title="What this report shows">
            <p className="font-size--small margin--none">
                {canDecide
                    ? "As head (PI) this report shows every submission of you and your group members that is currently shared outside the group: consortium shares (pending ones wait for your approval, see the Pending requests tab), and collaborations granted via approved collaboration requests from the explore view. A warning tag marks submissions with pending collaboration requests."
                    : "This report shows your submissions that are currently shared outside your group: consortium shares (pending ones wait for the approval of the head (PI) of the owning group, see the Pending requests tab), and collaborations granted via approved collaboration requests from the explore view. A warning tag marks submissions with pending collaboration requests."}
            </p>
        </Callout>
        <h5 className="margin-top--little font-weight--bold font-size--large">Consortiums</h5>
        <p className="font-size--small margin--none">
            Submissions shared with a consortium. Green tags are approved shares; pending tags
            wait for your approval.
        </p>
        {consortiumEntries.length === 0
            ? <p className="font-size--small">No submissions are shared with a consortium.</p>
            : consortiumEntries.map(entry => <SharedSubmissionRow
                key={entry.submission_tag}
                entry={entry}
                variant="consortium"
                pendingRequests={pendingCollabBySubmission[entry.submission_tag] || 0} />)}
        <h5 className="margin-top--little font-weight--bold font-size--large">Collaboration</h5>
        <p className="font-size--small margin--none">
            Submissions shared with individual users: collaborators added by the owner and
            read-only viewers granted via approved explore access requests (marked as viewer).
            These are not affected by consortium share terms.
        </p>
        {collaborationEntries.length === 0
            ? <p className="font-size--small">No submissions are shared with users via collaboration.</p>
            : collaborationEntries.map(entry => <SharedSubmissionRow
                key={entry.submission_tag}
                entry={entry}
                variant="collaboration"
                pendingRequests={pendingCollabBySubmission[entry.submission_tag] || 0} />)}
    </div>
}

SharedSubmissionRow.propTypes = {
    entry: PropTypes.object.isRequired,
    variant: PropTypes.oneOf(["consortium", "collaboration"]).isRequired,
    pendingRequests: PropTypes.number
}

/**
 * @description One sharing report row: the submission with its owner and, depending on the
 * section, the consortiums it is shared with or the collaborating users. A warning tag shows
 * how many collaboration requests are pending on the submission.
 * @param {Object} props
 * @param {Object} props.entry The report entry of one submission
 * @param {String} props.variant Whether the row is shown in the consortiums or collaboration section
 * @param {Number} [props.pendingRequests=0] Number of pending collaboration requests on the submission
 * @returns {JSX.Element} The sharing report row.
 */
function SharedSubmissionRow({ entry, variant, pendingRequests = 0 }) {
    const sharedConsortiumTags = _.isArray(entry.consortium_tags) ? entry.consortium_tags : []
    const pendingConsortiumTags = _.isArray(entry.pending_consortium_tags) ? entry.pending_consortium_tags : []
    const collaboratorTags = _.isArray(entry.collaborator_tags) ? entry.collaborator_tags : []
    const viewerTags = _.isArray(entry.viewer_tags) ? entry.viewer_tags : []
    return <div className="flex flex-column margin--little padding--little bg--lightgrey div--round">
        <div className="flex justify-between align-center">
            <div className="flex align-center" style={{ gap: "0.5rem" }}>
                <SubmissionLink tag={entry.submission_tag} />
                {pendingRequests > 0
                    ? <Tag minimal={true} round={true} intent="warning">
                        {pendingRequests} pending request{pendingRequests === 1 ? "" : "s"}
                    </Tag> : null}
            </div>
            {_.isString(entry.owner_tag)
                ? <span className="font-size--smallest">by <UserFullName tag={entry.owner_tag} /></span>
                : null}
        </div>
        {variant === "consortium"
            ? <div className="flex align-center flex-wrap" style={{ gap: "0.3rem", marginTop: "0.3rem" }}>
                {sharedConsortiumTags.map(tag => <Tag key={tag} minimal={true} round={true} intent="success">
                    <ConsortiumText tag={tag} />
                </Tag>)}
                {pendingConsortiumTags.map(tag => <Tag key={tag} minimal={true} round={true} intent="warning">
                    <ConsortiumText tag={tag} /> (pending)
                </Tag>)}
            </div>
            : <div className="flex align-center flex-wrap" style={{ gap: "0.3rem", marginTop: "0.3rem" }}>
                {collaboratorTags.map(tag => <Tag key={tag} minimal={true} round={true}>
                    <UserFullName tag={tag} />
                </Tag>)}
                {viewerTags.map(tag => <Tag key={`viewer-${tag}`} minimal={true} round={true} intent="warning">
                    <UserFullName tag={tag} /> (viewer)
                </Tag>)}
            </div>}
    </div>
}

ExploreScopeTargetRow.propTypes = {
    group: PropTypes.object.isRequired,
    isSelected: PropTypes.bool,
    isLoading: PropTypes.bool,
    onSelect: PropTypes.func,
    onRemove: PropTypes.func
}

/**
 * @description One row of the explore visibility allow list: a research group with a button to
 * add it to or remove it from the allow list, styled like the users list dialogs.
 * @param {Object} props
 * @param {Object} props.group The research group model (tag, text, abbreviation, institute, ...)
 * @param {Boolean} [props.isSelected] True if the group is part of the allow list
 * @param {Boolean} [props.isLoading] True while the allow list is being updated
 * @param {Function} props.onSelect Callback to add the group to the allow list
 * @param {Function} props.onRemove Callback to remove the group from the allow list
 * @returns {JSX.Element} The allow list research group row.
 */
function ExploreScopeTargetRow({ group, isSelected, isLoading, onSelect, onRemove }) {
    return <div className="padding--little div--round" style={{ backgroundColor: "#fefefe" }}>
        <div className="flex padding--little center-items justify-space-between">
            <div className="flex flex-column">
                <div>{group.text} ({group.abbreviation})</div>
                <div className="font-size--smallest">{group.institute}</div>
            </div>
            <div style={{ flexShrink: 0 }}>
                {isSelected
                    ? <RemoveButton isLoading={isLoading} fontColor={"#000000"} onRemove={() => onRemove(group.tag)} />
                    : <AddButton isLoading={isLoading} fontColor={"#000000"} onSelect={() => onSelect(group.tag)} />}
            </div>
        </div>
    </div>
}

ExploreScopeSelector.propTypes = {
    group_tag: PropTypes.string.isRequired
}

/**
 * @description Lets the head (PI) restrict the explore visibility of the research groups
 * submissions: visible to all research groups or only to the research groups of an explicit
 * allow list. The allow list shows all other research groups in alphabetical order with
 * Select all / Deselect all buttons.
 * @param {Object} props
 * @param {String} props.group_tag Research group tag
 * @returns {JSX.Element} The explore scope selector of one research group.
 */
function ExploreScopeSelector({ group_tag }) {
    const queryClient = useQueryClient()
    const { data: scope, isLoading } = api.researchgroups.useGetResearchGroupExploreScope(
        { tag: group_tag }, { staleTime: 60000, retry: false }
    )
    const { data: targets, isLoading: targetsIsLoading } = api.researchgroups.useGetResearchGroupExploreScopeTargets(
        { tag: group_tag }, { staleTime: 300000, retry: false }
    )
    const { mutate: setScope, isPending } = api.researchgroups.useSetResearchGroupExploreScope({
        onSuccess: (data) => {
            queryClient.setQueryData(["getResearchGroupExploreScope", group_tag], data)
            queryClient.invalidateQueries({ queryKey: ["getResearchGroupExploreScopeTargets", group_tag] })
        }
    })

    if (isLoading) return <div className="flex center-items padding--little"><Spinner size={16} /></div>

    const mode = _.isObject(scope) && scope.scope === "GROUPS" ? "GROUPS" : "ALL"
    const visibleTo = _.isObject(scope) && _.isArray(scope.visible_to) ? scope.visible_to : []
    const targetGroups = _.isArray(targets) ? targets : []

    const applyScope = (nextMode, nextVisibleTo) => setScope({ tag: group_tag, scope: nextMode, visible_to: nextVisibleTo })
    const handleModeSelect = (nextMode) => applyScope(nextMode, nextMode === "GROUPS" ? visibleTo : [])
    const handleSelect = (group_tag) => applyScope("GROUPS", _.union(visibleTo, [group_tag]))
    const handleRemove = (group_tag) => applyScope("GROUPS", visibleTo.filter(tag => tag !== group_tag))

    return <div className="margin-top--little padding--little bg--lightgrey div--round">
        <div className="flex align-center justify-space-between margin-bottom--little">
            <span className="font-size--small font-weight--bold">Visible to</span>
            <SegmentedControl
                small={true}
                value={mode}
                onValueChange={handleModeSelect}
                options={[
                    { label: "All research groups", value: "ALL" },
                    { label: "Selected research groups", value: "GROUPS" }
                ]}
            />
        </div>
        {mode === "GROUPS"
            ? <div className="flex flex-column">
                <div className="flex align-center justify-space-between font-size--small margin-bottom--little">
                    <span>Allowed research groups: <strong>{visibleTo.length}</strong> of {targetGroups.length}</span>
                    <span className="flex align-center" style={{ gap: "0.3rem" }}>
                        <Button
                            small={true}
                            text="Select all"
                            disabled={isPending || targetsIsLoading || targetGroups.length === 0 || visibleTo.length === targetGroups.length}
                            onClick={() => applyScope("GROUPS", targetGroups.map(group => group.tag))} />
                        <Button
                            small={true}
                            minimal={true}
                            text="Deselect all"
                            disabled={isPending || visibleTo.length === 0}
                            onClick={() => applyScope("GROUPS", [])} />
                    </span>
                </div>
                <div className="flex flex-column container--scroll-y-hide-x" style={{ maxHeight: "25vh", gap: "0.3rem" }}>
                    {targetsIsLoading ? <Spinner size={16} />
                        : targetGroups.length === 0
                            ? <p className="font-size--small margin--none">There are no other research groups yet.</p>
                            : targetGroups.map(group => <ExploreScopeTargetRow
                                key={group.tag}
                                group={group}
                                isSelected={visibleTo.includes(group.tag)}
                                isLoading={isPending}
                                onSelect={handleSelect}
                                onRemove={handleRemove} />)}
                </div>
                <p className="font-size--smallest margin--none margin-top--little">
                    Only the members of the selected research groups see the submissions of your
                    research group in the explore view. With an empty selection, users outside of
                    your research group do not see any of your submissions there. "Select all"
                    adds the research groups that currently exist: research groups that join
                    later are not included automatically - add them here once you want to share
                    with them.
                </p>
            </div>
            : <p className="font-size--smallest margin--none margin-top--little">
                All research groups - including research groups that join later - can discover
                your submissions in the explore view.
            </p>}
    </div>
}

ExploreGroupRow.propTypes = {
    group_tag: PropTypes.string.isRequired,
    user_tag: PropTypes.string,
    onInvalidate: PropTypes.func
}

/**
 * @description One explore visibility row for a research group. The head (PI) of the group
 * gets a switch to disable/enable the explore visibility; members see the current status
 * set by their PI.
 * @param {Object} props
 * @param {String} props.group_tag Research group tag
 * @param {String} props.user_tag Tag of the current user
 * @param {Function} props.onInvalidate Callback to invalidate the explore queries
 * @returns {JSX.Element|null} The explore visibility row.
 */
function ExploreGroupRow({ group_tag, user_tag, onInvalidate }) {
    const { data: heads, isLoading } = api.researchgroups.useGetResearchGroupHeads(
        { tag: group_tag }, { staleTime: 300000, retry: false }
    )
    const { data: exploreDisabled, isLoading: disabledIsLoading } = api.researchgroups.useGetResearchGroupExploreDisabled(
        { tag: group_tag }, { staleTime: 60000, retry: false }
    )
    const { mutate: setDisabled, isPending } = api.researchgroups.useSetResearchGroupExploreDisabled({ onSuccess: onInvalidate })
    if (isLoading || disabledIsLoading) return <div className="margin--little padding--little bg--lightgrey div--round"><Spinner size={16} /></div>
    const isHead = _.isArray(heads) && _.isString(user_tag) && heads.includes(user_tag)
    const isEnabled = exploreDisabled === false
    return <div className="flex flex-column margin--little padding--little bg--lightgrey div--round">
        <div className="flex align-center">
            <div style={{ flex: "1 1 auto", minWidth: 0 }}>
                <ResearchGroupTitle tag={group_tag} />
            </div>
            {isHead
                ? <Switch
                    innerLabelChecked="Disabled"
                    innerLabel="Enabled"
                    checked={!isEnabled}
                    disabled={isPending}
                    style={{ flexShrink: 0 }}
                    onChange={() => setDisabled({ tag: group_tag, disabled: !(!isEnabled) })} />
                : <Tag minimal={true} round={true} intent={!isEnabled ? "danger" : "success"}>
                    {!isEnabled ? "Disabled by PI" : "Enabled by PI"}
                </Tag>}
        </div>
        {isHead && isEnabled ? <ExploreScopeSelector group_tag={group_tag} /> : null}
    </div>
}

/**
 * @description The explore tab: lets heads (PIs) disable the explore visibility of their
 * research groups submissions. If disabled, users outside of the group do not see the groups
 * submissions in the explore view anymore and the members of the group lose access to the
 * explore tab.
 * @param {Object} props
 * @param {String} props.user_tag Tag of the current user
 * @returns {JSX.Element} The explore tab.
 */
function ConsortiumExploreTab({ user_tag }) {
    const queryClient = useQueryClient()
    const { data: group_tags, isLoading } = api.researchgroups.useGetResearchGroupsOfUser(
        { user_tag }, { enabled: _.isString(user_tag), staleTime: 300000, retry: false }
    )
    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: ["getMyExploreDisabled"] })
        queryClient.invalidateQueries({ queryKey: ["getResearchGroupExploreDisabled"] })
        queryClient.invalidateQueries({ queryKey: ["getResearchGroupExploreScope"] })
        queryClient.invalidateQueries({ queryKey: ["getPendingCollaborationRequests"] })
        queryClient.invalidateQueries({ queryKey: ["getSubmissionCollaborationRequests"] })
        queryClient.invalidateQueries({ queryKey: ["getMySharedSubmissionsOverview"] })
    }
    if (isLoading) return <div className="flex center-items padding--medium"><Spinner size={20} /></div>
    const groups = _.isArray(group_tags) ? group_tags : []
    return <div className="flex flex-column">
        <Callout intent="primary" title="What disabling explore means">
            <div className="font-size--small">
                If you disable explore for your research group, users outside of your group will not
                see the submissions of your group in the explore view anymore, and the members of
                your group lose access to the explore tab (they see an "Explore disabled by PI"
                message instead). All read-only viewer access granted to your groups submissions via
                explore access requests is revoked; manually added collaborators keep their access
                (similar to disagreeing to consortium share
                terms revoking the consortium shares). New research groups have explore disabled by
                default; use the toggle to enable it.
                While explore is enabled you can also restrict the visibility of your groups
                submissions to selected research groups instead of all research groups: research
                groups that are not on your allow list (e.g. a newly joined group) do not see
                your submissions in the explore view.
            </div>
        </Callout>
        {groups.length === 0 ? <p className="font-size--small">You are not a member of any research group.</p> :
            groups.map(group_tag => <ExploreGroupRow
                key={group_tag}
                group_tag={group_tag}
                user_tag={user_tag}
                onInvalidate={invalidate} />)}
    </div>
}

CollaborationRequestDecisionRow.propTypes = {
    request: PropTypes.object.isRequired,
    onInvalidate: PropTypes.func
}

/**
 * @description One pending collaboration request row with approve/deny actions (the backend
 * enforces that the current user may decide the request).
 * @param {Object} props
 * @param {Object} props.request The collaboration request
 * @param {Function} props.onInvalidate Callback to invalidate the request queries
 * @returns {JSX.Element} The decision row.
 */
function CollaborationRequestDecisionRow({ request, onInvalidate }) {
    const { mutate: approve, isPending: isApproving } = api.collaborations.usePostApproveCollaborationRequest({ onSuccess: onInvalidate, onError: onInvalidate })
    const { mutate: deny, isPending: isDenying } = api.collaborations.usePostDenyCollaborationRequest({ onSuccess: onInvalidate, onError: onInvalidate })
    const isWorking = isApproving || isDenying
    return <div className="flex justify-between align-center margin--little padding--little bg--lightgrey div--round">
        <div className="flex flex-column">
            <SubmissionLink tag={request.submission_tag} />
            {_.isString(request.requested_by) ? <div className="font-size--smallest">by <UserFullName tag={request.requested_by} /></div> : null}
            {_.isString(request.requested_for_group_tag) ?
                <div className="font-size--smallest">for <ResearchGroupTitle tag={request.requested_for_group_tag} /></div> : null}
            {_.isString(request.message) && request.message.length > 0 ?
                <div className="font-size--smallest">{_.truncate(request.message, { length: 120 })}</div> : null}
            {_.isNumber(request.created_at) ?
                <div className="font-size--smallest">{moment.unix(request.created_at / 1000).format("YYYY-MM-DD")}</div> : null}
        </div>
        <div className="flex">
            <Button small={true} intent="primary" text="Approve" loading={isWorking} onClick={() => approve({ request_tag: request.tag })} />
            <Button small={true} intent="danger" text="Deny" className="margin-left--little" loading={isWorking} onClick={() => deny({ request_tag: request.tag })} />
        </div>
    </div>
}

OutgoingCollaborationRequestRow.propTypes = {
    request: PropTypes.object.isRequired
}

/**
 * @description One read-only row for a collaboration request on a submission of another
 * research group (filed by the current user or by a member of their group). Shows the title of
 * the requested submission (public via the explore endpoint), the requesting user with their
 * group and the owning research group of the submission; these requests are decided by the
 * head (PI) of that group, so no actions are shown.
 * @param {Object} props
 * @param {Object} props.request The collaboration request
 * @returns {JSX.Element} The read-only request row.
 */
function OutgoingCollaborationRequestRow({ request }) {
    const status = _.isString(request.status) && request.status.length > 0 ? request.status : "pending"
    const title = _.isString(request.submission_title) && request.submission_title.length > 0 ? request.submission_title : null
    return <div className="flex justify-between align-center margin--little padding--little bg--lightgrey div--round">
        <div className="flex flex-column">
            {title
                ? <div><b>{title}</b> <span className="font-size--smallest">({request.submission_tag})</span></div>
                : <SubmissionLink tag={request.submission_tag} />}
            {_.isString(request.submission_group_tag)
                ? <div className="font-size--smallest">submission of <ResearchGroupTitle tag={request.submission_group_tag} /></div> : null}
            {_.isString(request.requested_by)
                ? <div className="font-size--smallest">requested by <UserFullName tag={request.requested_by} />
                    {_.isString(request.requested_for_group_tag) ? <> (<ResearchGroupTitle tag={request.requested_for_group_tag} />)</> : null}</div> : null}
            {_.isString(request.message) && request.message.length > 0 ?
                <div className="font-size--smallest">{_.truncate(request.message, { length: 120 })}</div> : null}
        </div>
        <Tag minimal={true} round={true} intent={status === "approved" ? "success" : status === "denied" ? "danger" : "warning"}>
            {status}
        </Tag>
    </div>
}

PendingRequestsTab.propTypes = {
    canDecide: PropTypes.bool,
    canDecideShareRequests: PropTypes.bool
}

/**
 * @description The pending requests tab: pending consortium share requests and pending
 * collaboration requests (both with approve/deny for deciders), plus an overview of the
 * requests filed on other groups' submissions. For group curators without PI status the
 * lists are read-only overviews - the decisions belong to the head (PI) of the owning group.
 * Incoming and outgoing collaboration requests are split by whether the requested submission
 * belongs to one of the users groups (per the shared submissions overview).
 * @param {Object} props
 * @param {Boolean} [props.canDecide=true] True if the current user may approve/deny collaboration requests
 * @param {Boolean} [props.canDecideShareRequests] True if the current user is the head (PI) of the
 * owners research group and may approve/deny consortium share requests (PI-only, backend enforced)
 * @returns {JSX.Element} The pending requests tab.
 */
function PendingRequestsTab({ canDecide = true, canDecideShareRequests = canDecide }) {
    const queryClient = useQueryClient()
    const { data: overview } = api.researchgroups.useGetMySharedSubmissionsOverview(
        {}, { staleTime: 30000, retry: false }
    )
    const { data: pendingShareRequests, isLoading: shareIsLoading } = api.consortiumShareRequests.useGetPendingConsortiumShareRequests(
        {}, { staleTime: 30000, refetchInterval: 60000, refetchOnWindowFocus: true, retry: false }
    )
    const { data: pendingCollabRequests, isLoading: collabIsLoading } = api.collaborations.useGetPendingCollaborationRequests(
        {}, { staleTime: 30000, refetchInterval: 60000, refetchOnWindowFocus: true, retry: false }
    )
    const { data: myRequests } = api.collaborations.useGetMyCollaborationRequests(
        {}, { staleTime: 30000, retry: false }
    )
    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: ["getPendingConsortiumShareRequests"] })
        queryClient.invalidateQueries({ queryKey: ["getPendingCollaborationRequests"] })
        queryClient.invalidateQueries({ queryKey: ["getMyCollaborationRequests"] })
        queryClient.invalidateQueries({ queryKey: ["getMySharedSubmissionsOverview"] })
        queryClient.invalidateQueries({ queryKey: ["getConsortiumSubmissions"] })
        queryClient.invalidateQueries({ queryKey: ["getPendingConsortiumShares"] })
        queryClient.invalidateQueries({ queryKey: ["getSubmissionCollaborationRequests"] })
    }
    const mySubmissionTags = new Set(
        (_.isArray(overview) ? overview : [])
            .filter(entry => _.isObject(entry) && _.isString(entry.submission_tag))
            .map(entry => entry.submission_tag)
    )
    const pendingCollab = _.isArray(pendingCollabRequests) ? pendingCollabRequests : []
    const incoming = pendingCollab.filter(request => _.isObject(request) && mySubmissionTags.has(request.submission_tag))
    const outgoing = pendingCollab.filter(request => _.isObject(request) && !mySubmissionTags.has(request.submission_tag))
    const myOwn = _.isArray(myRequests) ? myRequests : []
    const shareRequests = _.isArray(pendingShareRequests) ? pendingShareRequests : []
    const isLoading = shareIsLoading || collabIsLoading
    return <div className="flex flex-column">
        <Callout intent="primary" icon="info-sign" title={canDecide ? "Pending requests for your approval" : "Pending requests overview"}>
            <p className="font-size--small margin--none">
                {canDecide
                    ? "As head (PI) of your research group you approve or deny the pending consortium share requests and the pending collaboration requests on your groups submissions. The collaboration requests filed on submissions of other groups are listed below as an overview; they are decided by the head (PI) of the owning group."
                    : "The pending consortium share requests and collaboration requests concerning your research group are decided by the head (PI) of the owning group. Below is a read-only overview of the requests relevant to your group."}
            </p>
        </Callout>
        <h5 className="margin-top--little font-weight--bold font-size--large">Consortium share requests ({shareRequests.length})</h5>
        {isLoading ? <div className="flex center-items padding--little"><Spinner size={16} /></div>
            : <PendingConsortiumShareRequestsList isDialogTitle={true} readOnly={!canDecideShareRequests} />}
        <h5 className="margin-top--little font-weight--bold font-size--large">Collaboration requests to your group ({incoming.length})</h5>
        {isLoading ? <div className="flex center-items padding--little"><Spinner size={16} /></div>
            : incoming.length === 0
                ? <p className="font-size--small">No pending collaboration requests on your groups submissions.</p>
                : <div className="flex flex-column">
                    {incoming.map((request, idx) => canDecide
                        ? <CollaborationRequestDecisionRow key={`${request.tag}-${idx}`} request={request} onInvalidate={invalidate} />
                        : <OutgoingCollaborationRequestRow key={`${request.tag}-${idx}`} request={request} />)}
                </div>}
        <h5 className="margin-top--little font-weight--bold font-size--large">Collaboration requests on other groups' submissions ({outgoing.length + myOwn.length})</h5>
        {outgoing.length === 0 && myOwn.length === 0
            ? <p className="font-size--small">No pending collaboration requests on other groups' submissions.</p>
            : <div className="flex flex-column">
                {outgoing.map((request, idx) => <OutgoingCollaborationRequestRow key={`group-${request.tag}-${idx}`} request={request} />)}
                {myOwn.map((request, idx) => <OutgoingCollaborationRequestRow key={`my-${request.tag}-${idx}`} request={request} />)}
            </div>}
        <p className="font-size--smallest">Requests on other groups' submissions are approved by the head (PI) of the group that owns the submission.</p>
    </div>
}

ConsortiumSharingButton.propTypes = {
    user_tag: PropTypes.string,
    user_role: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
}

/**
 * @description Combined PI button for the topbar. Opens a dialog with the sharing controls of
 * the current user: the consortium share terms (with a short explanation of what agreeing and
 * disagreeing results in), the pending requests the PI has to decide (consortium share requests
 * and collaboration requests on the groups submissions, plus an overview of the requests filed
 * on other groups submissions), a general sharing report (where each submission of the users
 * groups is shared: consortiums and collaborating users), and the explore visibility setting of
 * the research groups the user heads. Replaces the former separate consortium terms button.
 * @param {Object} props
 * @param {String} props.user_tag Tag of the current user
 * @param {Number|String} [props.user_role] Role of the current user
 * @returns {JSX.Element|null} The sharing button with dialog.
 */
export function ConsortiumSharingButton({ user_tag, user_role }) {
    const [isOpen, setIsOpen] = useState(false)
    const [activeTab, setActiveTab] = useState(null)
    const { data: userConsortiums, isLoading: consortiumsIsLoading } = api.consortiums.useGetUserConsortiums(
        {}, { staleTime: 300000, retry: false }
    )
    const { data: pendingTerms, isLoading: termsIsLoading } = api.consortiumTerms.useGetPendingConsortiumTerms(
        {}, { staleTime: 60000, retry: false }
    )
    const { data: pendingShareRequests } = api.consortiumShareRequests.useGetPendingConsortiumShareRequests(
        {}, { staleTime: 30000, retry: false }
    )
    const { data: pendingCollabRequests } = api.collaborations.useGetPendingCollaborationRequests(
        {}, { staleTime: 30000, retry: false }
    )
    const { data: isHead, isLoading: headIsLoading } = api.researchgroups.useGetMyIsHead(
        {}, { staleTime: 300000, retry: false }
    )
    const isPlOrAbove = isHead === true || (_.isFinite(_.toNumber(user_role)) && _.toNumber(user_role) >= PI_ROLE_THRESHOLD)
    const canOpenSharing = isHead === true || (_.isFinite(_.toNumber(user_role)) && _.toNumber(user_role) >= GROUP_CURATOR_ROLE)
    if (consortiumsIsLoading || termsIsLoading || headIsLoading) return null
    const consortiumTags = _.isArray(userConsortiums) ? userConsortiums : []
    const pending = _.isArray(pendingTerms) ? pendingTerms : []
    const hasPendingTerms = pending.length > 0
    const pendingCount = (_.isArray(pendingShareRequests) ? pendingShareRequests.length : 0)
        + (_.isArray(pendingCollabRequests) ? pendingCollabRequests.length : 0)
    if (!canOpenSharing) return null
    const effectiveActiveTab = activeTab ?? (isPlOrAbove ? "terms" : "requests")

    return <>
        <div className="flex flex-column justify-center margin--little">
            <Button
                minimal={true}
                small={true}
                intent={hasPendingTerms || pendingCount > 0 ? "warning" : "none"}
                icon="share"
                text={pendingCount > 0 ? `Share (${pendingCount})` : "Share"}
                onClick={() => setIsOpen(true)} />
        </div>
        <Dialog
            isOpen={isOpen}
            title="Sharing"
            onClose={() => setIsOpen(false)}
            style={{ width: "60vw", minWidth: "600px", height: "70vh" }}>
            <DialogBody style={{ overflowY: "auto" }}>
                <Tabs
                    activeTabId={effectiveActiveTab}
                    onChange={setActiveTab}
                    renderActiveTabPanelOnly={false}>
                    {isPlOrAbove && <Tab id="terms" title="Share terms" panel={<ConsortiumTermsTab user_tag={user_tag} />} />}
                    <Tab id="requests" title="Pending requests" panel={<PendingRequestsTab canDecide={isPlOrAbove} canDecideShareRequests={isHead === true} />} />
                    <Tab id="report" title="Sharing report" panel={<SharedSubmissionsReportTab canDecide={isPlOrAbove} />} />
                    {isPlOrAbove && <Tab id="explore" title="Explore visibility" panel={<ConsortiumExploreTab user_tag={user_tag} />} />}
                    {isPlOrAbove && <Tab id="permissions" title="Permissions" panel={<CollaborationPermissionsFlow />} />}
                </Tabs>
            </DialogBody>
            <DialogFooter actions={<Button text="Close" onClick={() => setIsOpen(false)} />} />
        </Dialog>
    </>
}