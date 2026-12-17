import _ from "lodash"
import PropTypes from "prop-types"
import { useState } from "react"
import { api } from "@/api"
import { isHexColorLight } from "../../../services/checks/color"
import { DeleteButton } from "../../core/base/buttons/DeleteButton"

/**
 * @description A single row of the state overview: the immutable tag, the
 * editable name and color and whether the state is in use. Only admins can
 * edit; states that are connected to a submission or sample (in use) can
 * never be deleted. The tag is coerced to a number so that string tags from
 * the database work everywhere.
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
        <div className="flex gap--medium-small center-items">
            <div className="fixed-box" style={{ minWidth: "4rem" }}>{stateTag}</div>
            {isAdmin ? (
                <input
                    className="search-input"
                    type="text"
                    aria-label="State name"
                    value={stateName}
                    disabled={isPatching}
                    onChange={(e) => setStateName(e.target.value)}
                    onBlur={handleNameBlur}
                />
            ) : (
                <div>{stateName}</div>
            )}
            {isAdmin ? (
                <input
                    type="color"
                    aria-label="State color"
                    value={_.isString(stateColor) && /^#[0-9a-fA-F]{6}$/.test(stateColor) ? stateColor : "#000000"}
                    disabled={isPatching}
                    onChange={handleColorChange}
                />
            ) : (
                <div
                    className="div--round"
                    style={{
                        backgroundColor: stateColor,
                        width: "1.5rem",
                        height: "1.5rem",
                        color: isHexColorLight(stateColor) ? "black" : "white",
                    }}
                />
            )}
            <div>{inUse ? "In use" : "Unused"}</div>
            {isAdmin ? (
                <div className="flex center-items">
                    <DeleteButton callback={handleDelete} />
                    {inUse ? <div className="text--small">States in use can not be deleted.</div> : null}
                </div>
            ) : null}
            {isDeleting ? <div>Deleting...</div> : null}
            {error ? <div className="text--small" style={{ color: "darkred" }}>{error}</div> : null}
        </div>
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
