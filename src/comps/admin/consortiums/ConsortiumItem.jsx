import { ContextMenu, Menu, MenuDivider, MenuItem } from "@blueprintjs/core";
import { Loading } from "../../core/base/states/Loading";
import _ from "lodash";
import { api } from "@/api";
import { CreatedAt } from "@/comps/core/metrics/CreatedAt";
import { ConsortiumSubmissionsCount } from "./Submissions";
import { ConsortiumUsersCount } from "./UsersCount";

/**
 * @description Displays a consortium in the admin overview with a context menu to edit its
 * research groups (members/users) and to view its shared submissions.
 * @param {Object} props
 * @param {String} props.tag Consortium tag
 * @param {Boolean} props.canEditGroups Whether the current user may edit the research groups
 * of the consortium (only admins and curators)
 * @param {Function} props.setEditGroupsDialog Setter for the edit groups dialog state
 * @param {Function} props.setEditUsersDialog Setter for the edit members dialog state
 * @param {Function} props.setSubmissionsDialog Setter for the submissions dialog state
 * @returns {JSX.Element} The consortium item card.
 */
export function ConsortiumItem({ tag, canEditGroups, userRole = 0, isMember = false, setEditGroupsDialog, setEditUsersDialog, setSubmissionsDialog }) {

    const { data: consortium, isSuccess, isLoading, isFetching } = api.consortiums.useGetConsortiumByTag({ tag }, { enabled: _.isString(tag), staleTime: Infinity })
    const canEditMembers = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= 2
    return (<div className="div--round padding--medium" style={{ backgroundColor: "#fefefe", width: "100%" }}>

    {isSuccess && _.isObject(consortium) ?<ContextMenu content={<Menu>
            <MenuItem text={`${consortium.text}`} disabled />
            <MenuDivider />
            <MenuItem text="Edit research groups" label="" disabled={!canEditGroups} onClick={() => setEditGroupsDialog(prevValues => { return { ...prevValues, isOpen: true, tag, title: `Edit research groups for ${consortium.text}.` } })} />
            <MenuItem text="Edit members" label="" disabled={!canEditMembers} onClick={() => setEditUsersDialog(prevValues => { return { ...prevValues, isOpen: true, tag, title: `Edit members for ${consortium.text}.` } })} />
            <MenuItem text="View submissions" label="" disabled={!isMember} onClick={() => setSubmissionsDialog(prevValues => { return { ...prevValues, isOpen: true, tag, title: `Submissions shared with ${consortium.text}.` } })} />
            <MenuItem text="Delete" intent="danger" label="" disabled/>
        </Menu>}>
            <div className="flex justify-space-between" style={{width : "100%"}} >
                 <div className="flex flex-column justify-flex-start gap--tiny">
                    <CreatedAt createdat={consortium.created_at} addFromNow={false} />
                    <div className="flex"><div><h4>{consortium.text}</h4></div><div>({consortium.abbreviation})</div></div>
                    <div className="font-size--smallest flex flex-column ">
                        <span>{consortium.profile_text}</span>
                        <span>Link : <a href={consortium.url} target="_blank" rel="noopener noreferrer">{consortium.url}</a></span>
                    </div>
                    </div> 
                <div className="flex">
                    <ConsortiumUsersCount tag={tag} />
                    <ConsortiumSubmissionsCount tag={tag} canView={isMember} onShowSubmissions={() => setSubmissionsDialog(prevValues => { return { ...prevValues, isOpen: true, tag, title: `Submissions shared with ${consortium.text}.` } })} />
                </div>
            </div>
        </ContextMenu> : isLoading || isFetching ? <Loading /> : null}
        
    </div>)
}