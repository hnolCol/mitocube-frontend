import { api } from "@/api"
import { useState } from "react"
import { useSearchParamState } from "../../../hooks/useSearchParamState"
import { UserCount } from "./Count"
import _ from "lodash"
import { Alert, Dialog } from "@blueprintjs/core"
import { UserItem } from "./UserItem"
import { AddButton } from "@/comps/core/base/buttons/AddButton"
import { AddUserDialog } from "./dialogs/AddUser"
import { UserRoleSelection } from "./UserRoleSelection"

const ROLE_FILTER_NONE = -1
const LIMIT_OPTIONS = [10, 25, 50, 100]
const GROUP_CURATOR_ROLE = 2 // must match UserRolesEnum.GROUP_CURATOR in the backend; adding users requires role >= 2

export function UsersAdminView({ authenticationStatus }) {

    const [dialogState, setDialogState] = useState({ isOpen: false })
    const [alertState, setAlertState] = useState({ isOpen: false })
    const { searchString, setSearchString, debouncedSearchString, limit, setLimit, numberParam: roleParam } =
        useSearchParamState({ limitOptions: LIMIT_OPTIONS, numberParam: { key: "role", options: [1, 2, 3, 4], noneValue: ROLE_FILTER_NONE } })

    const selectedRole = roleParam?.value ?? ROLE_FILTER_NONE
    const roles = selectedRole === ROLE_FILTER_NONE ? undefined : [selectedRole]

    const [refreshKey, setRefreshKey] = useState(0)

    const { data: user_tags, isLoading, isError, refetch } = api.users.queryByQuery.useGetUserByQuery({
        search_string: debouncedSearchString,
        roles,
        limit
    })

    const isAdmin = _.toNumber(authenticationStatus?.role) === 4
    const canAddUser = _.isFinite(_.toNumber(authenticationStatus?.role)) && _.toNumber(authenticationStatus?.role) >= GROUP_CURATOR_ROLE

    return (
        <div className="div--expand padding--medium flex-column--full-height">
            <div className="flex flex-column margin--medium padding--medium gap--medium-small">
                <h3>Users</h3>
                <div className="flex">
                    <Alert
                        isOpen={alertState.isOpen}
                        intent="success"
                        confirmButtonText="OK"
                        onConfirm={() => setAlertState({ isOpen: false })}
                        onClose={() => setAlertState({ isOpen: false })}
                    >
                        <p>User created successfully.</p>
                    </Alert>
                    <Dialog isOpen={dialogState.isOpen} onClose={() => setDialogState({ isOpen: false })} title="Add new user">
                        <AddUserDialog
                            authenticationStatus={authenticationStatus}
                            onCancel={() => setDialogState({ isOpen: false })}
                            onCreated={() => {
                                setDialogState({ isOpen: false })
                                setAlertState({ isOpen: true })
                                setRefreshKey(k => k + 1)
                                refetch()
                            }}
                        />
                    </Dialog>
                    {canAddUser ? <AddButton onSelect={() => setDialogState({ isOpen: true })} /> : null}
                </div>
                <div className="flex flex-column div--expand padding--medium" style={{ gap: "0.4rem", minHeight: 0 }}>
                    <input
                        className="search-input"
                        type="text"
                        placeholder="Search users ..."
                        value={searchString}
                        onChange={(e) => setSearchString(e.target.value)}
                    />
                    <div className="flex center-items gap--default">
                        <span className="font-size--small">Filter by role:</span>
                        <UserRoleSelection
                            selectedRole={selectedRole}
                            onRoleChange={(role_tag) => roleParam?.setValue(selectedRole === _.toNumber(role_tag) ? ROLE_FILTER_NONE : _.toNumber(role_tag))}
                        />
                        <span className="font-size--small padding-left--little">Limit:</span>
                        {LIMIT_OPTIONS.map(option => (
                            <button
                                key={option}
                                className={"padding--little margin-left--little"}
                                style={{
                                    backgroundColor: option === limit ? "#efefef" : "transparent",
                                    borderRadius: "5px",
                                    border: "none",
                                    cursor: "pointer",
                                    fontSize: "0.8rem",
                                    fontWeight: option === limit ? 600 : 400
                                }}
                                onClick={() => setLimit(option)}
                            >
                                {option}
                            </button>
                        ))}
                    </div>
                    <div style={{ height: "1.5rem" }}>
                        {isError ? <span className="font-size--small font-color--error">Error loading users.</span> : null}
                        {isLoading ? <span className="font-size--small">Searching...</span> : null}
                    </div>
                    <div className="flex center-items font-size--small" style={{ color: "#666", gap: "0.3rem" }}>
                        <strong>{_.isArray(user_tags) ? user_tags.length : 0}</strong>
                        <span>/ <UserCount /> users (shown/total)</span>
                    </div>
                    <div style={{ height: "70vh", overflowY: "scroll", paddingBottom: "3rem", paddingRight: "0.5rem" }} className="flex flex-column">
                        {_.isArray(user_tags) ? user_tags.map((user_tag, idx) => (
                            <div key={`${user_tag}-${idx}-${refreshKey}`} className="margin-bottom--little">
                                <UserItem tag={user_tag} canBlock={isAdmin} canEditRole={isAdmin} canReset={isAdmin} />
                            </div>
                        )) : null}
                    </div>
                </div>
            </div>
        </div>
    )
}