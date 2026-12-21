import PropTypes, { array } from "prop-types"
import _ from "lodash"
import { MinimalSubmissionItem } from "./SubmissionItem"

import { getValueByKeyAndMergeToString } from "../../../services/arrays/transforms"
import { SubmissionFilterSelection } from "../filter"

import { StateHeader } from "./StateHeader"
import { api } from "@/api" 
import { useState } from "react"
import { MinimalUserIcon } from "@/comps/core/base/user"
import { UserFullName } from "@/comps/core/input/api/UserInput"
import APIError from "@/comps/core/error/APIerror"
import { PendingConsortiumShareRequestsList } from "./PendingConsortiumShareRequests"


export const SUBMISSIONS_BY_OPTIONS = ["state", "user", "date", "My Submissions"]
export const SUBMISSION_SORT_BY_OPTION = ["date", "views", "date_asc", "state_duration", "samples"]
export const SUBMISSION_SORT_BY_LABELS = { date: "Date", views: "Views", date_asc: "Date (Oldest)", state_duration: "State Duration", samples: "Samples" }

SubmissionsByState.propTypes = {
    submission_by_state: PropTypes.object.isRequired,
    minimal: PropTypes.bool
}

SubmissionsByUser.propTypes = {
    submission_by_user: PropTypes.object.isRequired,
    minimal: PropTypes.bool
}

/**
 * @description The component that displays a list of submissions grouped by their state.
 * It uses the SubmissionItem component to display each submission.
 * @param {Object} props - The props object.
 * @param {Object} props.submissionFilter - The submission filter object.
 * @param {Object} props.submissionsQuery - The submissions query object.
 * @param {boolean} [props.minimal = true] - If true, uses MinimalSubmissionItem, otherwise uses SubmissionItem.
 * @returns {JSX.Element} The SubmissionsByState component.
 */
export function SubmissionsByState({ submission_by_state, minimal = true, submissionsQuery }) {

    
    const { data: submissionStates } = api.submissions.states.useGetStates()

    return (
        <div>
            {_.isArray(submissionStates) && submissionStates
                .filter(state_tag => _.has(submission_by_state, state_tag) && _.isArray(submission_by_state[state_tag]) && submission_by_state[state_tag].length > 0)
                .map((state_tag, idx) => {
                    return <div key={`${state_tag}-${idx}`}>
                        <StateHeader key={`${idx}-${state_tag}`} tag={state_tag} />
                        <div className="flex flex-column padding-left--little margin-bottom--little gap--default">
                            {submission_by_state[state_tag].map((submission_tag, submissionIdx) => {
                                return (
                                    <div key={`${submission_tag}-${submissionIdx}`}>
                                        {minimal ? <MinimalSubmissionItem tag={submission_tag} state_tag={state_tag} detailView={submissionsQuery?.detailView === true} /> : null}
                                    </div>
                                )
                            })}
                        </div>
                    </div>
            }) }
        </div>

    )
}

export function SubmissionsByUser({ submission_by_user, minimal = true, submissionsQuery }) {
    const user_tags = _.keys(submission_by_user)
    return (
        <div>
            {_.isObject(submission_by_user) && _.map(user_tags, (user_tag, idx) => {
                return <div key={user_tag}>
                    <div className="flex center-items"><MinimalUserIcon user_tag={user_tag} /> <UserFullName tag={user_tag}/></div>
                    <div className="flex flex-column padding-left--little margin-bottom--little">
                    {_.isArray(submission_by_user[user_tag]) && submission_by_user[user_tag].map((submission_tag, submissionIdx) => {
                        return (
                            <div key={`${submission_tag}-${submissionIdx}`}>
                                {/* // If minimalView is true, use MinimalSubmissionItem, otherwise use SubmissionItem */}
                                {minimal ? <MinimalSubmissionItem tag={submission_tag} detailView={submissionsQuery?.detailView === true} /> : null}
                            </div>
                        )
                    })}
                    </div>
                </div>
            }) }
        </div>

    )
}

SubmissionsByDate.propTypes = {
    submission_by_date: PropTypes.object.isRequired,
    minimal: PropTypes.bool
}

SubmissionBy.propTypes = {
    submissionBy: PropTypes.string,
    submissionFilter: PropTypes.object.isRequired,
    submissionsQuery: PropTypes.object.isRequired,
    minimal: PropTypes.bool,
    validState: PropTypes.number
}

export function SubmissionsByDate({ submission_by_date, minimal = true, submissionsQuery }) {
    const date_tags = _.keys(submission_by_date)
    return (
        <div>
            {_.isObject(submission_by_date) && _.map(date_tags, (date_tag, idx) => {
                return <div key={`${date_tag}-${idx}`}>
                    <div><span>{date_tag}</span></div>
                    <div className="flex flex-column padding-left--little margin-bottom--little">
                    {_.isArray(submission_by_date[date_tag]) && submission_by_date[date_tag].map((submission_tag, submissionIdx) => {
                        return (
                            <div key={`${submission_tag}-${submissionIdx}`}>
                                {/* // If minimalView is true, use MinimalSubmissionItem, otherwise use SubmissionItem */}
                                {minimal ? <MinimalSubmissionItem tag={submission_tag} detailView={submissionsQuery?.detailView === true} /> : null}
                            </div>
                        )
                    })}
                    </div>
                </div>
            }) }
        </div>

    )
}




/**
 * 
 * @param {Object} props 
 * @param {string} props.submissionBy - The criteria to group submissions by. "state", "user", "date"
 * @returns 
 */
export function SubmissionBy({ submissionBy = "state", submissionFilter, submissionsQuery, minimal, validState  }) { 
    
    const submissionByState = submissionBy === "state" ? true : false
    const submissionByUser = submissionBy === "user" ? true : false 
    // const submissionByGenotype = submissionBy === "genotype" ? true : false 
    const submissionByDate = submissionBy === "date" ? true : false 
    
    const stateFilter = _.isNumber(validState) ? _.toString(validState) : _.has(submissionFilter,"states") && submissionFilter.states.size > 0 
        ? _.join(Array.from(submissionFilter.states),";") 
        : null
    
    const genotypeTagString = _.isArray(submissionFilter["genotype_tag"]) && submissionFilter["genotype_tag"].length > 0
        ? _.join(submissionFilter["genotype_tag"], ";")
        : null
    const caTagsString = _.isArray(submissionFilter["ca_tags"]) && submissionFilter["ca_tags"].length > 0
    ? _.join(submissionFilter["ca_tags"], ";")
    : null
    const traitTagsString = _.isArray(submissionFilter["trait_tags"]) && submissionFilter["trait_tags"].length > 0
    ? _.join(submissionFilter["trait_tags"], ";")
    : null

    const { data: submission_by, isLoading, isFetching, isSuccess, isError, error } = api.submissions.query.useGetSubmissionByQuery({
            search_string: submissionsQuery.plain.length === 0 ? null : submissionsQuery.plain,
            limit: submissionsQuery.limit,
            group_by_state: submissionByState,
            group_by_user: submissionByUser,
            group_by_date : submissionByDate,
            state: stateFilter,
            sample_state: submissionFilter.sample_state ?? null,
            sort_by_views : submissionsQuery.sort_by_views,
            sort_order: submissionsQuery.sort_order || "desc",
            sort_by_state_duration: submissionsQuery.sort_by_state_duration || false,
            sort_by_samples: submissionsQuery.sort_by_samples || false,
            genotype_tag: genotypeTagString,
            user_tags: getValueByKeyAndMergeToString({ array: submissionFilter["user"], keyName: "tag" }),  
            user_role: submissionFilter.user_role || null,
            attribute_tag: getValueByKeyAndMergeToString({ array: submissionFilter["attribute_tag"], keyName: "tag" }),
            ca_tags: caTagsString,
            trait_tags: traitTagsString,
            ca_search_string: submissionFilter.ca_search_string || null,
            include_sample_ca: submissionFilter.include_sample_ca || false,
            consortium_tags: submissionFilter.consortium_tags?.join(";"),
            research_group_tags: submissionFilter.research_group_tags?.join(";"),
        }, { staleTime: 0 })
    return (<div>

        {isError ? <APIError error={error} /> : null}
        {isLoading || isFetching ? <div>Loading...</div> : null}
        {_.isEmpty(submission_by) && isSuccess ? <div>No submissions found.</div> : null}
        {isSuccess && _.isObject(submission_by) ?
            submissionByState ?
                <SubmissionsByState submission_by_state={submission_by} submissionFilter={submissionFilter} submissionsQuery={submissionsQuery} minimal={minimal} /> : 
                submissionByUser ? <SubmissionsByUser submission_by_user={submission_by} submissionFilter={submissionFilter} submissionsQuery={submissionsQuery} minimal={minimal} /> : 
            submissionByDate ? <SubmissionsByDate submission_by_date={submission_by} submissionFilter={submissionFilter} submissionsQuery={submissionsQuery} minimal={minimal} /> : null : null}

    </div>)
}




SubmissionContainer.propTypes = {
    submissionFilter: PropTypes.object.isRequired,
    setSubmissionQuery: PropTypes.func.isRequired,
    setSubmissionFilter: PropTypes.func.isRequired,
    orderBy: PropTypes.string,
    validState: PropTypes.number,
}


export function SubmissionContainer({ submissionFilter, setSubmissionFilter, submissionsQuery, setSubmissionQuery, validState, authenticationStatus, ...props}) {
    const [orderBy, setOrderBy] = useState("state")

    const fixedState = _.isNumber(validState)
    const stateFilter = _.isNumber(validState) ? _.toString(validState) : _.has(submissionFilter,"states") && submissionFilter.states.size > 0 
        ? _.join(Array.from(submissionFilter.states),";") 

        : null
    
    const genotypeTagString = _.isArray(submissionFilter["genotype_tag"]) && submissionFilter["genotype_tag"].length > 0
        ? _.join(submissionFilter["genotype_tag"], ";")
        : null

    const caTagsString = _.isArray(submissionFilter["ca_tags"]) && submissionFilter["ca_tags"].length > 0
    ? _.join(submissionFilter["ca_tags"], ";")
    : null
    const traitTagsString = _.isArray(submissionFilter["trait_tags"]) && submissionFilter["trait_tags"].length > 0
    ? _.join(submissionFilter["trait_tags"], ";")
    : null
    const { data: counts, isSuccess } = api.submissions.query.useGetSubmissionQueryCount({
        search_string: submissionsQuery.plain.length === 0 ? null : submissionsQuery.plain,
        limit: submissionsQuery.limit,
        state: stateFilter,
        genotype_tag: genotypeTagString,
        user_tags: getValueByKeyAndMergeToString({ array: submissionFilter["user"], keyName: "tag" }), 
        user_role: submissionFilter.user_role || null,
        attribute_tag: getValueByKeyAndMergeToString({ array: submissionFilter["attribute_tag"], keyName: "tag" }),
        ca_tags: caTagsString,
        trait_tags: traitTagsString,
        include_sample_ca: submissionFilter.include_sample_ca || false,
        ca_search_string: submissionFilter.ca_search_string || null,
        consortium_tags: submissionFilter.consortium_tags?.join(";"),
        research_group_tags: submissionFilter.research_group_tags?.join(";"),
    }, { staleTime: 5000 })

    const { data: isHead } = api.researchgroups.useGetMyIsHead({}, { staleTime: 300000, retry: false })

    return (
        <div>
            <PendingConsortiumShareRequestsList readOnly={isHead !== true} />
            <SubmissionFilterSelection {...{
                submissionFilter,
                setSubmissionFilter,
                submissionsQuery,
                setSubmissionQuery,
                submissionQueryResult : counts,
                orderBy, 
                setOrderBy,
                fixedState:  fixedState,
                isSuccess,
                authenticationStatus          
            }}
                children={
                    
                    <div>
                       <SubmissionBy submissionBy={orderBy} submissionFilter={submissionFilter} submissionsQuery={submissionsQuery} validState={validState} /> 
                    </div>
                }
            />
        </div>

    )
}
