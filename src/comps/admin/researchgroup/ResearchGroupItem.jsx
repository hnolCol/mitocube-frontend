import { ContextMenu, Menu, MenuDivider, MenuItem } from "@blueprintjs/core";
import { Loading } from "../../core/base/states/Loading";
import _ from "lodash"
import { api } from "@/api";
import { CreatedAt } from "@/comps/core/metrics/CreatedAt";
import { ResearchGroupUsersCount } from "./ResearchGroupUsersCount";
import { ResearchGroupSubmissionsCount } from "./ResearchGroupSubmissionCount";
import { ResearchGroupPI } from "./ResearchGroupPI";

export function ResearchGroupItem({ tag, setEditUsersDialog, setEditDialog, setEditPIDialog, canEdit = false }) {
    
    const { data: research_group, isSuccess, isLoading, isFetching } = api.researchgroups.useGetResearchGroupByTag({ tag }, { enabled: _.isString(tag), staleTime: Infinity })
    return (<div className="div--round padding--medium" style={{ backgroundColor: "#fefefe", width: "100%" }}>

    {isSuccess && _.isObject(research_group) ?<ContextMenu content={<Menu>
            <MenuItem text={`${research_group.text}`} disabled />
            <MenuDivider />
            <MenuItem text="Edit" label="" disabled={!canEdit} onClick={() => setEditDialog(prevValues => { return { ...prevValues, isOpen: true, tag } })} />
            <MenuItem text="Edit PI" label="" disabled={!canEdit} onClick={() => setEditPIDialog(prevValues => { return { ...prevValues, isOpen: true, tag } })} />
            <MenuItem text="Edit users" label="" disabled={!canEdit} onClick={() => setEditUsersDialog(prevValues => { return { ...prevValues, isOpen: true, tag, title: `Edit users for ${research_group.name}.` } })} />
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
                    <ResearchGroupPI tag={tag} onAddPI={() => setEditPIDialog(prevValues => { return { ...prevValues, isOpen: true, tag } })} />
                    
                    </div> 
                <div className="flex">
                    <ResearchGroupUsersCount tag={tag} />
                    <ResearchGroupSubmissionsCount  tag={tag} />
                </div>
            </div>
        </ContextMenu> : isLoading || isFetching ? <Loading /> : null}
        
    </div>)
}