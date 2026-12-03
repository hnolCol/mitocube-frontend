import { Button } from "@blueprintjs/core";
import { AddResearchGroupDialog } from "./AddGroup";
import { useState } from "react";
import _ from "lodash";
import { ResearchGroupView } from "./View";
import { EditResearchGroupUsersDialog } from "./EditGroupUsers";
import { EditResearchGroupDialog } from "./EditGroup";
import { EditResearchGroupPIDialog } from "./EditGroupPI";

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend; group edits require curator/admin

/**
 * @description Displays the research groups and allows to modify them. 
 * @returns 
 */
export function AdminResearchGroup({ authenticationStatus }) {
    const [refetchTrigger, setRefetchTrigger] = useState(undefined)
    const [isAddDialogOpen, setIsOpen] = useState(false)
    const [editUsersDialog, setEditUsersDialog] = useState({ isOpen: false, tag: undefined, title: undefined })
    const [editDialog, setEditDialog] = useState({ isOpen: false, tag: undefined })
    const [editPIDialog, setEditPIDialog] = useState({ isOpen: false, tag: undefined })

    const canEdit = _.isFinite(_.toNumber(authenticationStatus?.role)) && _.toNumber(authenticationStatus?.role) >= CURATOR_ROLE
    const handleAddDialogClose = () => {
        setIsOpen(false)
        setRefetchTrigger(Math.random())
    }

    return <div>
        <AddResearchGroupDialog
            isOpen={isAddDialogOpen}
            onClose={handleAddDialogClose} />
        <EditResearchGroupUsersDialog
            isOpen={editUsersDialog.isOpen}
            tag={editUsersDialog.tag}
            title={editUsersDialog.title}
            onClose={() => setEditUsersDialog({ isOpen: false, tag: undefined, title : undefined })} />
        <EditResearchGroupDialog
            isOpen={editDialog.isOpen}
            tag={editDialog.tag}
            onClose={() => setEditDialog({ isOpen: false, tag: undefined })} />
        <EditResearchGroupPIDialog
            isOpen={editPIDialog.isOpen}
            tag={editPIDialog.tag}
            onClose={() => setEditPIDialog({ isOpen: false, tag: undefined })} />

        <h2>Research Groups</h2>

        {canEdit ? (
            <Button
                minimal={true}
                onClick={() => setIsOpen(prevValue => !prevValue)}
                icon={"plus"} />
        ) : null}
        
        <ResearchGroupView refetchTrigger={refetchTrigger} setEditUsersDialog={setEditUsersDialog} setEditDialog={setEditDialog} setEditPIDialog={setEditPIDialog} canEdit={canEdit} userTag={authenticationStatus?.tag} userRole={authenticationStatus?.role} />
    </div>
}