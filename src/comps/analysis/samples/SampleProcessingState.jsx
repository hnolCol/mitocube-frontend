import _ from "lodash"
import { OptionButton } from "@/comps/core/base/buttons/OptionButton"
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
 * @description Option button row to select a sample processing state for the bulk
 * update of selected samples, styled like the other app option buttons and showing
 * the color of each state.
 * @param {Object} props
 * @param {Number} props.value - The currently selected state tag.
 * @param {Function} props.onChange - Called with the selected state tag.
 * @returns {JSX.Element} The processing state option button row.
 */
export function SampleProcessingStateSelect({ value, onChange }) {

    const { data: states } = api.samples.processingStates.useGetSampleProcessingStates()

    return <div className="flex center-items">
        {_.map(states, (state, stateName) =>
            <OptionButton key={state.tag} isSelected={_.isNumber(value) && value === state.tag} onClick={() => onChange(state.tag)}>
                <span style={{ display: "inline-block", width: "0.6rem", height: "0.6rem", borderRadius: "50%", backgroundColor: _.isString(state.color) ? state.color : "#9e9e9e", marginRight: "0.35rem" }} />
                <span>{titleFormat(stateName)}</span>
            </OptionButton>)}
    </div>
}
