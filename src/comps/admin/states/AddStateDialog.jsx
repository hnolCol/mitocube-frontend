import _ from "lodash"
import PropTypes from "prop-types"
import { useState } from "react"
import { Button, Dialog, InputGroup } from "@blueprintjs/core"
import { api } from "@/api"

/**
 * @description Dialog to add a new state (submission or sample processing
 * state). The backend allocates the immutable tag; the admin only chooses
 * the name and the color.
 */
export function AddStateDialog({ kind, onClose }) {

    const usePost = kind === "submission" ? api.states.usePostSubmissionState : api.states.usePostProcessingState
    const { mutate: postState, isLoading } = usePost()

    const [name, setName] = useState("")
    const [color, setColor] = useState("#cfcfcf")
    const [error, setError] = useState(null)

    const handleAdd = () => {
        setError(null)
        if (_.trim(name).length === 0) {
            setError("The state name must not be empty.")
            return
        }
        postState({ name: _.trim(name), color }, {
            onSuccess: () => onClose(true),
            onError: (err) => {
                setError(_.get(err, "response.data.detail", "The state could not be added."))
            },
        })
    }

    return (
        <Dialog
            isOpen
            title={kind === "submission" ? "Add Submission State" : "Add Processing State"}
            onClose={() => onClose(false)}
            style={{ width: "min(500px,85vw)" }}
            canOutsideClickClose={false}
        >
            <div className="padding--medium flex flex-column gap--medium-small">
                <label>
                    <div>Name</div>
                    <InputGroup
                        placeholder="e.g. MEASURING_PAUSED"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </label>
                <label className="flex flex-column gap--small">
                    <div>Color</div>
                    <div className="flex gap--medium-small center-items">
                        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
                        <div className="div--round" style={{ backgroundColor: color, width: "1.5rem", height: "1.5rem" }} />
                    </div>
                </label>
                <div className="flex gap--medium-small">
                    <Button text="Add State" intent="primary" loading={isLoading} onClick={handleAdd} />
                    <Button text="Cancel" onClick={() => onClose(false)} />
                </div>
                {error ? <div style={{ color: "darkred" }}>{error}</div> : null}
            </div>
        </Dialog>
    )
}

AddStateDialog.propTypes = {
    kind: PropTypes.oneOf(["submission", "processing"]).isRequired,
    onClose: PropTypes.func.isRequired,
}
