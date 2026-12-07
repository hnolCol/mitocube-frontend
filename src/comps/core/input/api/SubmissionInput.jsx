import { api } from "@/api"
import { SubmissionTitle } from "@/comps/submission/view/SubmissionTitle"
import PropTypes from "prop-types"
import _ from "lodash"
import { BaseInput } from "./BaseInput"

SubmissionInput.propTypes = {
    selected_submission_tags: PropTypes.arrayOf(PropTypes.string).isRequired,
    onSelect: PropTypes.func.isRequired,
    state: PropTypes.number,
    renderExtra: PropTypes.func
}
export function SubmissionInput({ selected_submission_tags = [], onSelect, minimal = false, state = undefined, renderExtra = null }) {


    return <BaseInput
        selected_tags={selected_submission_tags}
        render_children={(submission_tag) => <span className="flex center-items" style={{ gap: "0.35rem" }}>
            <SubmissionTitle tag={submission_tag} showCopyToClipboard={false} showEdit={false} />
            {_.isFunction(renderExtra) ? renderExtra(submission_tag) : null}
        </span>}
        api_hook={api.submissions.query.useGetSubmissionByQuery}
        onSelect={onSelect}
        minimal={minimal}
        api_hook_params={{ group_by_state : false, state : state }}
        placeholder={selected_submission_tags.length > 0 ? `${selected_submission_tags.length} submission(s) selected` : "Select submission..."}
    />

}
