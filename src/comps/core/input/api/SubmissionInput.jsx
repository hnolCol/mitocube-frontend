import { api } from "@/api"
import { SubmissionTitle } from "@/comps/submission/view/SubmissionTitle"
import PropTypes from "prop-types" 
import _ from "lodash" 
import { useEffect } from "react"
import { BaseInput } from "./BaseInput"

SubmissionInput.propTypes = {
    selected_submission_tags: PropTypes.arrayOf(PropTypes.string).isRequired,
    onSelect: PropTypes.func.isRequired,
    state: PropTypes.number
}

/**
 * The submission title of a dropdown item. If the submission is not accessible
 * for the user, its title cannot be fetched and the complete row is hidden
 * (instead of rendering an empty row).
 */
export function SubmissionItemTitle({ tag, hide }) {

    const { data: submission_title, isError, isSuccess } = api.submissions.title.useGetSubmissionTitle(
        { tag },
        { enabled: _.isString(tag) && tag.length > 0 }
    )

    useEffect(() => {
        if (isError || (isSuccess && !_.isString(submission_title))) hide()
    }, [hide, isError, isSuccess, submission_title])

    return <SubmissionTitle tag={tag} showCopyToClipboard={false} showEdit={false} />
}

export function SubmissionInput({ selected_submission_tags = [], onSelect, minimal = false, state = undefined }) {


    return <BaseInput
        selected_tags={selected_submission_tags}
        render_children={(tag, { hide }) => <SubmissionItemTitle tag={tag} hide={hide} />}
        api_hook={api.submissions.query.useGetSubmissionByQuery}
        onSelect={onSelect}
        minimal={minimal}
        api_hook_params={{ group_by_state : false, state : state }}
        placeholder={selected_submission_tags.length > 0 ? `${selected_submission_tags.length} submission(s) selected` : "Select submission..."}
    />

}
