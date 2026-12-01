// import ResearchGroupIcon from "../../svg/icons/chartSelection/ResearchGroup";

// import {api} from "@/api"

// export function ResearchGroupInput({selectedItems, onItemSelect, minimal = true }) {

//     // const { data : researchgroups, isSuccess } = api.research_groups.useGetResearchGroups()

//     return (
//         <ResearchGroupIcon 
//             placeholder="Research Group.."
//             items={[]} //research groups
//             textKey="name"
//             labelKey=""
//             minimal={minimal}
//             callbackKey={"research_group"}
//             selectedItems={selectedItems}
//             callback={onItemSelect}
//             />
//     )
// }

import { api } from "@/api"
import PropTypes from "prop-types"
import { BaseInput } from "./BaseInput"

export function ResearchGroupTitle({ tag }) {
    const { data: rg } = api.researchgroups.useGetResearchGroupByTag(
        { tag },
        { enabled: tag && tag.length > 0 }
    )
    return <span>{rg?.text || tag}</span>
}

ResearchGroupInput.propTypes = {
    selected_rg_tags: PropTypes.arrayOf(PropTypes.string),
    onSelect: PropTypes.func.isRequired,
    placeholder: PropTypes.string,
    api_hook_params: PropTypes.object
}

export function ResearchGroupInput({ selected_rg_tags = [], onSelect, placeholder = "Select Research Group", api_hook_params = {} }) {
    return <BaseInput
        selected_tags={selected_rg_tags}
        render_children={(rg_tag) => <ResearchGroupTitle tag={rg_tag} />}
        api_hook={api.researchgroups.useGetResearchGroupsByQuery}
        api_hook_params={api_hook_params}
        onSelect={onSelect}
        placeholder={placeholder} />
}