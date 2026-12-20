

import { Select } from "@blueprintjs/select"
import { useState } from "react" 
import PropTypes from "prop-types" 
import useDebounce from "@/hooks/useDebounce"
import _ from "lodash" 
import { motion } from "framer-motion"
import { HIGHLIGHT_COLOR } from "../../colors/colorPalette";


/**
 * A single selectable item in the dropdown. render_children may call the passed
 * hide callback (e.g. when the item turns out to be inaccessible for the user)
 * to remove the complete row including its button background.
 */
function BaseInputItem({ tag, render_children, selected, minimal, handleClick, disabled = false }) {
    const [hidden, setHidden] = useState(false)

    const hide = () => setHidden(true)

    if (hidden) return null

    return <motion.button
        whileHover={{ backgroundColor: disabled ? undefined : "#b6ccf5d8" }}
        onClick={() => { if (!disabled) handleClick(tag) }}
        disabled={disabled}
        style={{ width: "100%", opacity: disabled ? 0.5 : 1, cursor: disabled ? "not-allowed" : undefined }}
            className={`${minimal ? "basic-button--small" : "basic-button"}`}>
            <div className="flex justify-start">
                {selected ? <span style={{ marginRight: "0.5rem" }}>✓</span> : null}
                {render_children(tag, { hide })}
                </div>
        </motion.button>
}

BaseInput.propTypes = {
    render_children: PropTypes.func.isRequired,
    api_hook: PropTypes.func.isRequired,
    onSelect: PropTypes.func.isRequired,
    selected_tags: PropTypes.arrayOf(PropTypes.string),
    placeholder: PropTypes.string,
    isOptionDisabled: PropTypes.func,
    minimal: PropTypes.bool
}
export function BaseInput({ render_children, api_hook, onSelect, selected_tags, placeholder = "Select", api_hook_params = {} , fill = true, minimal = false, isOptionDisabled = null }) {
    const [search, setSearch] = useState("")
    const search_string = useDebounce(search, 300)
    const { data: item_tags, } = api_hook({ search_string, ...api_hook_params }, { enabled: true })
    const handleRenderItem = (tag, { handleClick }) => {
        return <div className="margin--tiny" key={tag}>
            <BaseInputItem {...{ tag, render_children, selected: selected_tags.includes(tag), minimal, handleClick,
                disabled: _.isFunction(isOptionDisabled) ? isOptionDisabled(tag) : false }} />
            </div>
    }
    
    const handleSelect = (tag) => {
        onSelect(tag)
    }

    return <Select  
        
        items={_.isArray(item_tags) ? item_tags : []} itemRenderer={handleRenderItem}
        onItemSelect={handleSelect}
        onQueryChange={(query) => setSearch(query)}
        popoverContentProps={{
            onWheelCapture: (e) => e.stopPropagation(),
            onTouchMoveCapture: (e) => e.stopPropagation(),
        }}>
        <button style={{width : fill ? "100%" : "auto"}} className={`${minimal ? "basic-button--small" : "basic-button"}`}>{placeholder}</button>
    </Select>

}
