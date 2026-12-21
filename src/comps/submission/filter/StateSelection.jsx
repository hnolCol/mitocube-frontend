import _ from "lodash"
import { motion } from "framer-motion"
import { isHexColorLight } from "../../../services/colors"
import { Divider } from "@blueprintjs/core"
import { api } from "@/api"
import { PopoverNext, PopoverAnimation } from "@blueprintjs/core"
import { StateHeader } from "../view/StateHeader"

export function StateFilterButton({ tag, setSubmissionFilter, submissionFilter, onHoverStart }) {

    const { data: stateName } = api.states.useGetStateName({ tag })
    const { data: stateColor } = api.states.useGetStateColor({ tag })
    
    const stateFilterActive = _.has(submissionFilter, "states") && submissionFilter.states.size > 0
    const isStateFilter = stateFilterActive ? submissionFilter.states.has(tag) : false
    


    const handleClick = () => {
        let statesForFiltering = stateFilterActive ? submissionFilter.states : new Set()
        if (!stateFilterActive) {
            statesForFiltering.add(tag)
        }
        else if (isStateFilter) {
            statesForFiltering.delete(tag)
        }
        else {
            statesForFiltering.add(tag)
        }

        setSubmissionFilter(prevValues => { return { ...prevValues, states: statesForFiltering } })
    }

    return _.isString(stateColor) && _.isString(stateName) ? <motion.button
        onClick={handleClick}
        className="state__filter__button margin--very-little flex center-items justify-center"
        whileHover={{ color: "#000", backgroundColor: "#fafafa" }}
        transition={{ duration: 0.1 }}
        onHoverStart={_.isFunction(onHoverStart) ? () => onHoverStart(tag) : undefined}
        onHoverEnd={_.isFunction(onHoverStart) ? () => onHoverStart(undefined) : undefined}
        style={{
            backgroundColor: stateColor,
            opacity: !isStateFilter && stateFilterActive ? 0.3 : 1.0,
            color: isHexColorLight(stateColor) ? "#000" : "#fff"
        }}>
        <div>
            {stateName[0].toUpperCase()}
            {/* {_.isNumber(numberSubmissionWithTag)?` (${numberSubmissionWithTag})`:"" */}
        </div>

       
    </motion.button> : null

}



export function StateSelection({ setSubmissionFilter, submissionFilter}) {
    const { data: submissionStates } = api.submissions.states.useGetStates()
    

    return (
        <div className="margin-top--little">
            <h4>States</h4>
            <div className="flex flex--wrap">
            {_.isArray(submissionStates) && submissionStates.map(state_tag => {
                return <PopoverNext animation={PopoverAnimation.MINIMAL}
                    interactionKind="hover" placement="top"
                    content={<div style={{ minWidth: "100px", alignContent: "center" }} className="padding--little flex"><StateHeader tag={state_tag} colorBackground={false} colorFontByState={true} /></div>} key={state_tag}>
                    <StateFilterButton
                    key={state_tag}
                    tag={state_tag}
                    {...{ submissionFilter, setSubmissionFilter}} />
                </PopoverNext>
            })}
                {/* <div className="flex center-items margin-left--little">
                    <div>{isSuccess && hoverState ? `${titleFormat(states.states_inv[hoverState])} ${_.has(data, hoverState) ? `(${data[hoverState].submission_count})` : ""}` : null}</div>
                </div> */}
            </div>
            
            <Divider />
            </div>
    )
}


/**
 * @description Filter by the samples' processing state: shows submissions with at least one
 * sample currently in the selected state. Single select - clicking the active state clears
 * the filter. Rendered below the submission state filter in the filter panel.
 */
export function SampleStateSelection({ setSubmissionFilter, submissionFilter }) {
    const { data: sampleStates } = api.samples.processingStates.useGetSampleProcessingStates()
    const activeTag = _.isNumber(submissionFilter?.sample_state) ? submissionFilter.sample_state : null
    // two letter code per state: the initials of the words (PRE_LYSIS -> PL) or the
    // first two letters of a single word (LYSED -> LY) - unique for the enum
    const stateCode = (name) => {
        const words = _.split(name, "_")
        return words.length > 1 ?
            `${words[0][0]}${words[1][0]}`.toUpperCase() :
            name.slice(0, 2).toUpperCase()
    }

    const handleClick = (tag) => {
        setSubmissionFilter((prevValues) => ({
            ...prevValues,
            sample_state: activeTag === tag ? null : tag
        }))
    }

    return <div className="margin-top--little">
        <h4>Sample processing state</h4>
        <div className="font-size--smallest" style={{ color: "#888", marginBottom: "0.25rem" }}>
            At least one sample of the submission is in the selected processing state.
        </div>
        <div className="flex flex--wrap">
            {_.isObject(sampleStates) && _.map(sampleStates, (state, name) =>
                <PopoverNext animation={PopoverAnimation.MINIMAL}
                    interactionKind="hover" placement="top"
                    key={state.tag}
                    content={<div style={{ minWidth: "150px" }} className="padding--little flex center-items gap--little">
                        <span style={{ width: "0.6rem", height: "0.6rem", borderRadius: "50%",
                            display: "inline-block", flexShrink: 0, background: state.color }} />
                        <span className="font-size--small">{name}</span>
                        <span className="font-size--smallest" style={{ color: "#888" }}>at least one sample in this state</span>
                    </div>}>
                    <button
                        title={name}
                        onClick={() => handleClick(state.tag)}
                        className="state__filter__button margin--very-little flex center-items justify-center"
                        style={{
                            backgroundColor: state.color,
                            opacity: activeTag !== null && activeTag !== state.tag ? 0.3 : 1.0,
                            color: isHexColorLight(state.color) ? "#000" : "#fff"
                        }}>
                        {stateCode(name)}
                    </button>
                </PopoverNext>)}
        </div>

        <Divider />
    </div>
}