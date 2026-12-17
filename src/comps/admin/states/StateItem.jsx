import _ from "lodash"
import PropTypes from "prop-types"
import { useState } from "react"
import { Button } from "@blueprintjs/core"
import { api } from "@/api"

/**
 * @description One row of the state table: the immutable tag, the editable
 * name and color and whether the state is in use. Only admins can edit;
 * states that are connected to a submission or sample (in use) can never be
 * deleted. The tag is coerced to a number so that string tags from the
 * database work everywhere.
 */
export function StateItem({ kind, tag, name, color, inUse, isAdmin, onUpdated }) {

    const stateTag = _.toNumber(tag)
    const [stateName, setStateName] = useState(name)
    const [stateColor, setStateColor] = useState(color)
    const [error, setError] = useState(null)

    const usePatch = kind === "submission" ? api.states.usePatchSubmissionState : api.states.usePatchProcessingState
    const useDelete = kind === "submission" ? api.states.useDeleteSubmissionState : api.states.useDeleteProcessingState

    const { mutate: patchState, isLoading: isPatching } = usePatch()
    const { mutate: deleteState, isLoading: isDeleting } = useDelete()

    const handleUpdate = (updates) => {
        setError(null)
        patchState({ tag: stateTag, ...updates }, {
            onSuccess: (updated) => {
                if (_.isObject(updated)) {
                    setStateName(updated.name)
                    setStateColor(updated.color)
                }
                if (_.isFunction(onUpdated)) onUpdated()
            },
            onError: (err) => {
                setError(_.get(err, "response.data.detail", "The state could not be updated."))
            },
        })
    }

    const handleDelete = () => {
        setError(null)
        deleteState({ tag: stateTag }, {
            onSuccess: () => {
                if (_.isFunction(onUpdated)) onUpdated()
            },
            onError: (err) => {
                setError(_.get(err, "response.data.detail", "The state could not be deleted."))
            },
        })
    }

    const handleNameBlur = () => {
        if (!isAdmin) return
        const trimmed = _.trim(stateName)
        if (trimmed.length === 0 || trimmed === name) {
            setStateName(name)
            return
        }
        handleUpdate({ name: trimmed })
    }

    const handleColorChange = (event) => {
        if (!isAdmin) return
        const newColor = event.target.value
        setStateColor(newColor)
        handleUpdate({ color: newColor })
    }

    return (
        <tr>
            <td>{stateTag}</td>
            <td>
                {isAdmin ? (
                    <input
                        className="search-input"
                        type="text"
                        aria-label="State name"
                        value={stateName}
                        disabled={isPatching}
                        onChange={(e) => setStateName(e.target.value)}
                        onBlur={handleNameBlur}
                        style={{ width: "auto", minWidth: "10rem", margin: "0" }}
                    />
                ) : (
                    stateName
                )}
            </td>
            <td>
                {isAdmin ? (
                    <input
                        type="color"
                        aria-label="State color"
                        value={_.isString(stateColor) && /^#[0-9a-fA-F]{6}$/.test(stateColor) ? stateColor : "#000000"}
                        disabled={isPatching}
                        onChange={handleColorChange}
                        style={{ width: "1.5rem", height: "1.5rem", padding: "0", border: "none", background: "transparent" }}
                    />
                ) : (
                    <div
                        className="div--round"
                        style={{ backgroundColor: stateColor, width: "1rem", height: "1rem" }}
                    />
                )}
            </td>
            <td className="font-size--small">
                {inUse ? "In use (protected)" : "Unused"}
            </td>
            {isAdmin ? (
                <td>
                    <div className="flex gap--little center-items">
                        <Button
                            icon="cross"
                            intent="danger"
                            minimal
                            small
                            aria-label="Delete state"
                            disabled={isDeleting || inUse || isPatching}
                            onClick={handleDelete}
                        />
                        {error ? <span className="font-size--small" style={{ color: "darkred" }}>{error}</span> : null}
                    </div>
                </td>
            ) : null}
        </tr>
    )
}

StateItem.propTypes = {
    kind: PropTypes.oneOf(["submission", "processing"]).isRequired,
    tag: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    name: PropTypes.string,
    color: PropTypes.string,
    inUse: PropTypes.bool,
    isAdmin: PropTypes.bool,
    onUpdated: PropTypes.func,
}
