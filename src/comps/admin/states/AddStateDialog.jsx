import _ from "lodash"
import PropTypes from "prop-types"
import { useState } from "react"
import { Button, Dialog, InputGroup, NumericInput } from "@blueprintjs/core"
import { api } from "@/api"

/**
 * @description Dialog to add a new state (submission or sample processing
 * state). The admin can optionally define the state tag (the number that
 * determines the display order of the states, spaced by 10, e.g. 25 for a
 * state between 20 and 30); if left empty the backend allocates the next
 * free tag. Once created the tag is immutable.
 */
export function AddStateDialog({ kind, onClose }) {

    const usePost = kind === "submission" ? api.states.usePostSubmissionState : api.states.usePostProcessingState
    const { mutate: postState, isLoading } = usePost()

    const [name, setName] = useState("")
    const [color, setColor] = useState("#cfcfcf")
    const [tag, setTag] = useState("")
    const [error, setError] = useState(null)

    const handleAdd = () => {
        setError(null)
        if (_.trim(name).length === 0) {
            setError("The state name must not be empty.")
            return
        }
        const stateTag = _.trim(tag)
        postState({ name: _.trim(name), color, ...(stateTag.length > 0 ? { tag: _.toInteger(stateTag) } : {}) }, {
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
                <label className="flex flex-column gap--smallest">
                    <div>Tag (display order, spaced by 10; optional)</div>
                    <NumericInput
                        placeholder="auto"
                        value={tag}
                        onValueChange={(value) => setTag(_.isFinite(value) ? String(value) : "")}
                        minorStepSize={5}
                        stepSize={10}
                        majorStepSize={50}
                    />
                    <div className="font-size--small">
                        The tag determines at which position the state is displayed (e.g. 25 sits between 20 and 30).
                        It is allocated automatically if left empty and can never be changed afterwards.
                    </div>
                </label>
                <label className="flex flex-column gap--smallest">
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
