import _ from "lodash"
import { HTMLSelect } from "@blueprintjs/core"
import { api } from "@/api"
import { titleFormat } from "@/services/format/string"

/**
 * @description Colored chip displaying the current processing state of a sample
 * (e.g. lysed, digested, on Evotip). The state and the colors are provided by
 * the backend (GET /api/samples/processing_states). If the sample has no
 * processing state yet, nothing is displayed.
 * @param {Object} props
 * @param {String} props.tag - The tag of the sample.
 * @param {String} [props.state_tag] - The current state tag if already known (avoids an extra request).
 * @returns {JSX.Element} The processing state chip.
 */
export function SampleProcessingStateChip({ tag, state_tag = undefined }) {

    const knownStateTag = _.isNumber(state_tag) ? state_tag : undefined
    const { data: fetchedStateTag } = api.samples.processingStates.useGetSampleProcessingState(
        { tag }, { enabled: _.isString(tag) && !_.isNumber(knownStateTag) }
    )
    const current_state_tag = _.isNumber(knownStateTag) ? knownStateTag : fetchedStateTag

    // the name and color are resolved via the separate state endpoints
    // (/api/states/samples/{tag}/name and /color), like for the submission states
    const { data: stateName } = api.states.useGetSampleStateName(
        { tag: current_state_tag }, { enabled: _.isNumber(current_state_tag) }
    )
    const { data: color } = api.states.useGetSampleStateColor(
        { tag: current_state_tag }, { enabled: _.isNumber(current_state_tag) }
    )

    if (!_.isNumber(current_state_tag) || !_.isString(stateName)) return null

    return <span style={{
        display: "inline-block",
        padding: "0.15rem 0.6rem",
        borderRadius: "1rem",
        color: "white",
        backgroundColor: _.isString(color) ? color : "#9e9e9e",
        fontSize: "0.8rem",
        fontWeight: "bold"
    }}>
        {titleFormat(stateName)}
    </span>
}

/**
 * @description Dropdown to select a sample processing state, showing the state
 * names with their colors. Used for the bulk state update of selected samples.
 * @param {Object} props
 * @param {Number} props.value - The currently selected state tag.
 * @param {Function} props.onChange - Called with the selected state tag.
 * @returns {JSX.Element} The state selection dropdown.
 */
export function SampleProcessingStateSelect({ value, onChange }) {

    const { data: states } = api.samples.processingStates.useGetSampleProcessingStates()

    return <HTMLSelect
        value={_.isNumber(value) ? value : ""}
        onChange={(event) => onChange(_.toNumber(event.target.value))}>
        <option value="" disabled>Select processing state...</option>
        {_.map(states, (state, stateName) =>
            <option key={stateName} value={state.tag}>{titleFormat(stateName)}</option>)}
    </HTMLSelect>
}
