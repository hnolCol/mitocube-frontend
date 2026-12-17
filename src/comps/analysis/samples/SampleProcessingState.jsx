import _ from "lodash"
import { MenuItem, Button } from "@blueprintjs/core"
import { Select } from "@blueprintjs/select"
import { useQueryClient } from "@tanstack/react-query"
import { api } from "@/api"
import { titleFormat } from "@/services/format/string"

/**
 * @description Colored chip displaying the current processing state of a sample
 * (e.g. lysed, digested, on Evotip). The state and the colors are provided by
 * the backend (GET /api/samples/processing_states). If the sample has no
 * processing state yet, nothing is displayed.
 * @param {Object} props
 * @param {String} props.tag - The tag of the sample.
 * @param {Number} [props.state_tag] - The current state tag if already known (avoids an extra request).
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
 * @description Menu item of the sample processing state selection menu, styled like
 * the submission state menu items: the item text is shown in the color of the state.
 * @param {Object} props
 * @param {Object} props.state - The state entry ({ tag, color }) from GET /samples/processing_states.
 * @param {String} props.stateName - The name of the state.
 * @param {Number} [props.current_state_tag] - The currently selected state tag; the matching item is disabled.
 * @returns {JSX.Element} The menu item.
 */
function ProcessingStateMenuItem({ state, stateName, current_state_tag, handleClick, modifiers }) {
    return <MenuItem
        active={modifiers.active}
        disabled={modifiers.disabled || (_.isNumber(current_state_tag) && state.tag === current_state_tag)}
        key={state.tag}
        onClick={handleClick}
        text={titleFormat(stateName)}
        style={{ color: _.isString(state.color) ? state.color : undefined }}
    />
}

/**
 * @description Dropdown menu to select a sample processing state, aligned with the
 * submission state selection menu (StateSelectionMenu): a Blueprint Select with
 * the state names shown in their colors.
 * @param {Object} props
 * @param {Number} [props.value] - The currently selected state tag.
 * @param {Function} props.onChange - Called with the selected state tag.
 * @param {JSX.Element} props.trigger - The trigger element opening the menu.
 * @returns {JSX.Element} The processing state menu.
 */
export function SampleProcessingStateMenu({ value = undefined, onChange, trigger }) {

    const { data: states } = api.samples.processingStates.useGetSampleProcessingStates()
    const entries = _.map(states, (state, stateName) => ({ state, stateName }))

    return <Select
        items={entries}
        onItemSelect={(item) => {
            if (_.isFunction(onChange)) onChange(item.state.tag)
        }}
        filterable={false}
        itemRenderer={(item, { handleClick, modifiers }) => (
            <ProcessingStateMenuItem {...item} handleClick={handleClick} modifiers={modifiers} current_state_tag={value} />
        )}>
        {trigger}
    </Select>
}

/**
 * @description Selector for the bulk processing state update of selected samples,
 * aligned with the submission state menu: a button with the current selection
 * (or a placeholder) and a chevron that opens the colored state menu.
 * @param {Object} props
 * @param {Number} props.value - The currently selected state tag.
 * @param {Function} props.onChange - Called with the selected state tag.
 * @returns {JSX.Element} The state selector.
 */
export function SampleProcessingStateSelect({ value, onChange }) {

    const { data: states } = api.samples.processingStates.useGetSampleProcessingStates()
    const selected = _.find(states, (state) => _.isNumber(value) && state.tag === value)
    const selectedName = _.findKey(states, (state) => _.isNumber(value) && state.tag === value)

    return <SampleProcessingStateMenu
        value={value}
        onChange={onChange}
        trigger={<Button
            small
            rightIcon="chevron-down"
            text={_.isString(selectedName) ? titleFormat(selectedName) : "Select processing state..."}
            style={_.isNumber(value) && _.isPlainObject(selected) ? { color: selected.color } : undefined} />
        } />
}

/**
 * @description Chip displaying the current processing state of a sample with a
 * chevron button to change the state of this single sample (like the submission
 * state indicator), e.g. on the sample cards and in the compact samples table.
 * @param {Object} props
 * @param {String} props.tag - The tag of the sample.
 * @param {String} props.submission_tag - The tag of the submission (for cache invalidation).
 * @returns {JSX.Element} The chip with the state change menu.
 */
export function SampleProcessingStateChipWithMenu({ tag, submission_tag }) {

    const queryClient = useQueryClient()
    const { data: state_tag } = api.samples.processingStates.useGetSampleProcessingState(
        { tag }, { enabled: _.isString(tag) }
    )

    const { mutate: setSampleProcessingState } = api.samples.processingStates.useSetSampleProcessingState({
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["getSampleProcessingState", tag] })
            queryClient.invalidateQueries({ queryKey: ["getSampleProcessingStateHistory", tag] })
            if (_.isString(submission_tag)) {
                queryClient.invalidateQueries({ queryKey: ["getSubmissionSampleProcessingStates", submission_tag] })
                queryClient.invalidateQueries({ queryKey: ["getSubmissionProcessingStateCounts", submission_tag] })
                queryClient.invalidateQueries({ queryKey: ["getSubmissionProcessingStateTransitions", submission_tag] })
            }
        }
    })

    return <div className="flex center-items" style={{ gap: "0.2rem", justifyContent: "center" }}>
        <SampleProcessingStateChip tag={tag} state_tag={state_tag} />
        <SampleProcessingStateMenu
            value={state_tag}
            onChange={(state) => setSampleProcessingState({ sample_tags: [tag], state })}
            trigger={<Button icon="chevron-down" minimal small />} />
    </div>
}
