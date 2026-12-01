import { useState } from "react"
import { Dialog, Callout } from "@blueprintjs/core"
import { api } from "@/api"
import { useQueryClient } from "@tanstack/react-query"
import _ from "lodash"

export function UnblockUserDialog({ tag, isOpen, onClose }) {
    const queryClient = useQueryClient()
    const [unblockError, setUnblockError] = useState(undefined)
    const { mutate: unblockUser, isPending } = api.users.active.usePostUnblockUser({
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["getUserActive", tag] })
            queryClient.invalidateQueries({ queryKey: ["getPublicUserByLabel", tag] })
            queryClient.invalidateQueries({ queryKey: ["getAdminUsers"] })
            setUnblockError(undefined)
            if (_.isFunction(onClose)) onClose(true)
        },
        onError: (error) => {
            setUnblockError(error?.response?.data?.detail || "Failed to unblock user.")
        }
    })

    const handleUnblock = () => unblockUser({ tag })

    const handleClose = () => {
        setUnblockError(undefined)
        if (_.isFunction(onClose)) onClose(false)
    }

    return (
        <Dialog isOpen={isOpen} onClose={handleClose} title="Unblock user">
            <div className="padding--medium">
                <p>
                    Unblocking the user <strong>{tag}</strong> allows the user to login again.
                </p>
                {_.isString(unblockError) ? (
                    <Callout intent="danger" style={{ marginBottom: 12 }}>
                        {unblockError}
                    </Callout>
                ) : null}
                <div className="flex justify-end gap--small">
                    <button
                        disabled={isPending}
                        className="dialog-button"
                        type="button"
                        onClick={handleClose}
                    >
                        Cancel
                    </button>
                    <button
                        disabled={isPending}
                        className={`dialog-button bg--blue-light ${isPending ? "opacity--disabled" : ""}`}
                        type="button"
                        onClick={handleUnblock}
                    >
                        {isPending ? "Unblocking..." : "Unblock user"}
                    </button>
                </div>
            </div>
        </Dialog>
    )
}
