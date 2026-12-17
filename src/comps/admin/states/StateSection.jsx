import PropTypes from "prop-types"
import { AddButton } from "../../core/base/buttons/AddButton"
import { StateItem } from "./StateItem"

/**
 * @description One stacked state section (e.g. "Submission State" or
 * "Processing State") with its header and the list of states.
 * Non-admins only see the states; admins can add, rename, recolor and
 * delete (unused) states.
 */
export function StateSection({ header, description, kind, states, isLoading, isAdmin, onAdd, onUpdated }) {

    return (
        <div className="flex flex-column gap--medium-small">
            <div className="flex flex-column">
                <h4 className="margin--none">{header}</h4>
                <p className="margin--none">{description}</p>
            </div>
            <div className="flex">
                <AddButton onSelect={onAdd} disabled={!isAdmin} />
            </div>
            <div className="flex flex-column gap--small">
                {isLoading ? null : (
                    states.length === 0 ? <div>No states found.</div> :
                    states.map((state) => (
                        <StateItem
                            key={state.tag}
                            kind={kind}
                            tag={state.tag}
                            name={state.name}
                            color={state.color}
                            inUse={state.in_use}
                            isAdmin={isAdmin}
                            onUpdated={onUpdated}
                        />
                    ))
                )}
            </div>
        </div>
    )
}

StateSection.propTypes = {
    header: PropTypes.string.isRequired,
    description: PropTypes.string,
    kind: PropTypes.oneOf(["submission", "processing"]).isRequired,
    states: PropTypes.array,
    isLoading: PropTypes.bool,
    isAdmin: PropTypes.bool,
    onAdd: PropTypes.func,
    onUpdated: PropTypes.func,
}
