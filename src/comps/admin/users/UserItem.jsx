import { api } from "@/api"; import { useNavigate } from "react-router"
import { motion } from "framer-motion"
import { Tag } from "@blueprintjs/core"
import { useState } from "react"
import _ from "lodash"
import { CreatedAt } from "../../core/metrics/CreatedAt"
import { BlockUserDialog } from "./dialogs/BlockUser"
import { UnblockUserDialog } from "./dialogs/UnblockUser"
import { EditUserRoleDialog } from "./dialogs/EditUserRole"
import { ResetAccountDialog } from "./dialogs/ResetAccount"
import { ResetMfaDialog } from "./dialogs/ResetMfa"
import moment from "moment"

const ROLE_LABELS = {
    1: "Standard",
    2: "Group Curator",
    3: "Curator",
    4: "Admin"
}
const ROLE_INTENTS = {
    2: "warning",
    3: "warning",
    4: "danger"
}

export function UserItem({ tag, redirectOnClick = true, onClick, canBlock = false, canEditRole = false, canReset = false }) {
    const redirect = useNavigate()
    const [isBlockDialogOpen, setIsBlockDialogOpen] = useState(false)
    const [isUnblockDialogOpen, setIsUnblockDialogOpen] = useState(false)
    const [isEditRoleDialogOpen, setIsEditRoleDialogOpen] = useState(false)
    const [isResetAccountDialogOpen, setIsResetAccountDialogOpen] = useState(false)
    const [isResetMfaDialogOpen, setIsResetMfaDialogOpen] = useState(false)
    const {data : user, isLoading, isError, error} = api.users.core.useGetPublicUserByTag({tag}, {enabled: tag && tag.length > 0})
    const { data: isUserActive } = api.users.active.useGetUserIsActive({ tag }, { enabled: _.isString(tag) && tag.length > 0 })
    const { data: userRole } = api.users.roles.useGetUserRoleByTag(
        { tag }, { enabled: _.isString(tag) && tag.length > 0, retry: false })
    // admin only: full user information incl. last login and MFA status
    const { data: adminUsers } = api.users.core.useGetAdminUsers(
        { enabled: _.isBoolean(canReset) ? canReset : false, staleTime: 60000 })
    const adminUser = _.isArray(adminUsers?.users) ? adminUsers.users.find(u => u.tag === tag) : undefined

    if (isLoading) return <div>Loading user...</div>
    if (isError) return <div>Error loading user: {error.message}</div>
    return (
        <div className="flex align-center justify-space-between submission__item__container user__item__container bg--white" style={{ backgroundColor: "#fff" }}>
            <motion.button
                disabled={!isUserActive}
                style={{ backgroundColor: "#fff", border: "none" }}
                whileHover={{ backgroundColor: "#e0e0e0" }}
                onClick={(e) => {
                    onClick ? onClick(e) : null
                    // Redirect to the submission view
                    redirectOnClick ? redirect(`/admin/users/${tag}`) : null
                    e.stopPropagation()
                }}>
                            <div className="flex">
                                    <div className="flex">
                     {_.isNumber(user.created_at) ?
                        <CreatedAt createdat={user.created_at} addFromNow={false} /> : null}
                                        <span className="padding-left--little">{"|\u00a0"}{`${user.firstname} ${user.lastname}`} </span>
                        {isUserActive === false ?
                            <span className="padding-left--little font-color--error" title="This user is blocked and cannot login">
                                {"|\u00a0"}(blocked)
                            </span> : null}
                    </div>
                </div>
            </motion.button>
            <div className="flex align-center gap--small">
                {_.isNumber(userRole) ?
                    <Tag
                    minimal
                    intent={ROLE_INTENTS[userRole] || "none"}
                    title={`User role: ${userRole}`}
                    style={{ borderRadius: 3 }}
                >
                    {_.isString(ROLE_LABELS[userRole]) ? ROLE_LABELS[userRole] : "Guest"}
                </Tag> : null}
                <Tag
                    minimal
                    intent={isUserActive ? "success" : "danger"}
                    title={isUserActive ? "User is active" : "User is blocked"}
                >
                    {isUserActive ? "Active" : "Blocked"}
                </Tag>
                {_.isObject(adminUser) ? (
                    <Tag
                        minimal
                        intent={adminUser.mfa_enabled ? "success" : "none"}
                        title={adminUser.mfa_enabled ? "Multi-factor authentication is enabled for this user" : "Multi-factor authentication is not enabled for this user"}
                    >
                        {adminUser.mfa_enabled ? "MFA" : "No MFA"}
                    </Tag>
                ) : null}
                {_.isObject(adminUser) ? (
                    <span className="font-size--small" style={{ color: "#666" }} title="Last login of this user">
                        {_.isNumber(adminUser.last_login)
                            ? `Last login: ${moment(_.toNumber(adminUser.last_login)).format("DD.MM.YYYY HH:mm")}`
                            : "Last login: never"}
                    </span>
                ) : null}
                {canEditRole ? (
                    <button
                        className="basic-button--small"
                        onClick={(e) => {
                            e.stopPropagation()
                            setIsEditRoleDialogOpen(true)
                        }}
                    >
                        Edit
                    </button>
                ) : null}
                {isUserActive && canBlock ? (
                    <button
                        className="basic-button--small"
                        onClick={(e) => {
                            e.stopPropagation()
                            setIsBlockDialogOpen(true)
                        }}
                    >
                        Block
                    </button>
                ) : null}
                {isUserActive === false && canBlock ? (
                    <button
                        className="basic-button--small"
                        onClick={(e) => {
                            e.stopPropagation()
                            setIsUnblockDialogOpen(true)
                        }}
                    >
                        Unblock
                    </button>
                ) : null}
                {isUserActive && canReset ? (
                    <button
                        className="basic-button--small"
                        onClick={(e) => {
                            e.stopPropagation()
                            setIsResetMfaDialogOpen(true)
                        }}
                    >
                        Reset MFA
                    </button>
                ) : null}
                {isUserActive && canReset ? (
                    <button
                        className="basic-button--small"
                        onClick={(e) => {
                            e.stopPropagation()
                            setIsResetAccountDialogOpen(true)
                        }}
                    >
                        Reset account
                    </button>
                ) : null}
            </div>
            <BlockUserDialog
                tag={tag}
                isOpen={isBlockDialogOpen}
                onClose={() => setIsBlockDialogOpen(false)}
            />
            <UnblockUserDialog
                tag={tag}
                isOpen={isUnblockDialogOpen}
                onClose={() => setIsUnblockDialogOpen(false)}
            />
            {canEditRole ? (
                <EditUserRoleDialog
                    tag={tag}
                    role={_.isNumber(userRole) ? userRole : undefined}
                    isOpen={isEditRoleDialogOpen}
                    onClose={() => setIsEditRoleDialogOpen(false)}
                />
            ) : null}
            {canReset ? (
                <ResetMfaDialog
                    tag={tag}
                    isOpen={isResetMfaDialogOpen}
                    onClose={() => setIsResetMfaDialogOpen(false)}
                />
            ) : null}
            {canReset ? (
                <ResetAccountDialog
                    tag={tag}
                    isOpen={isResetAccountDialogOpen}
                    onClose={() => setIsResetAccountDialogOpen(false)}
                />
            ) : null}
        </div>
    )
}
