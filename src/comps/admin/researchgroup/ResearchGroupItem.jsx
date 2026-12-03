import { ContextMenu, Menu, MenuDivider, MenuItem } from "@blueprintjs/core";
import { Loading } from "../../core/base/states/Loading";
import _ from "lodash"
import { api } from "@/api";
import { CreatedAt } from "@/comps/core/metrics/CreatedAt";
import { ResearchGroupUsersCount } from "./ResearchGroupUsersCount";
import { ResearchGroupSubmissionsCount } from "./ResearchGroupSubmissionCount";
import { ResearchGroupPI } from "./ResearchGroupPI";

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend
const GROUP_CURATOR_ROLE = 2 // must match UserRolesEnum.GROUP_CURATOR in the backend

export function ResearchGroupItem({ tag, setEditUsersDialog, setEditDialog, setEditPIDialog, canEdit = false, userTag, userRole }) {

    const { data: research_group, isSuccess, isLoading, isFetching } = api.researchgroups.useGetResearchGroupByTag({ tag }, { enabled: _.isString(tag), staleTime: Infinity })
    const { data: heads } = api.researchgroups.useGetResearchGroupHeads({ tag }, { enabled: _.isString(tag), staleTime: 300000, retry: false })
    const { data: myGroups } = api.researchgroups.useGetResearchGroupsOfUser({ user_tag: userTag }, { enabled: _.isString(userTag), staleTime: 300000 })

    const role = _.toNumber(userRole)
    const isHead = _.isArray(heads) && _.isString(userTag) && heads.includes(userTag)
    const isMember = _.isArray(myGroups) && myGroups.includes(tag)
    // group properties: curators/admins, the head (PI) of the group, or a group curator member of the group
    const canEditGroup = canEdit || isHead || (_.isFinite(role) && role >= GROUP_CURATOR_ROLE && isMember)
    
    return (<div className="div--round padding--medium" style={{ backgroundColor: "#fefefe", width: "100%" }}>

    {isSuccess && _.isObject(research_group) ?<ContextMenu content={<Menu>
            <MenuItem text={`${research_group.text}`} disabled />
            <MenuDivider />
            <MenuItem text="Edit" label="" disabled={!canEditGroup} onClick={() => setEditDialog(prevValues => { return { ...prevValues, isOpen: true, tag } })} />
            <MenuItem text="Edit PI" label="" disabled={!canEditGroup} onClick={() => setEditPIDialog(prevValues => { return { ...prevValues, isOpen: true, tag } })} />
            <MenuItem text="Edit users" label="" disabled={!canEditGroup} onClick={() => setEditUsersDialog(prevValues => { return { ...prevValues, isOpen: true, tag, title: `Edit users for ${research_group.name}.` } })} />
            <MenuItem text="Block all users" label="" disabled />
            <MenuItem text="Delete" intent="danger" label="" disabled/>
        </Menu>}>
            <div className="flex justify-space-between" style={{width : "100%"}} >
                 <div className="flex flex-column justify-flex-start gap--tiny">
            
                    <CreatedAt createdat={research_group.created_at} addFromNow={false} />
                
                    <div className="flex"><div><h4>{research_group.text}</h4></div><div>({research_group.abbreviation})</div></div>
                    <div className="font-size--smallest flex flex-column ">
                        <span>{research_group.address}</span>
                        <span>Link : <a href={research_group.url} target="_blank" rel="noopener noreferrer">{research_group.url}</a></span>
                    </div>
                    <ResearchGroupPI tag={tag} canAddPI={canEditGroup} onAddPI={() =>  setEditPIDialog(prevValues => { return { ...prevValues, isOpen: true, tag } })} />
                    
                    </div> 
                <div className="flex">
                    <ResearchGroupUsersCount tag={tag} />
                    <ResearchGroupSubmissionsCount  tag={tag} />
                </div>
            </div>
        </ContextMenu> : isLoading || isFetching ? <Loading /> : null}
        
    </div>)
}