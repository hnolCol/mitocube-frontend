import _ from "lodash"
import PropTypes from "prop-types"
import { AddButton } from "../../core/base/buttons/AddButton"
import { StateItem } from "./StateItem"

/**
 * @description One stacked state section (e.g. "Submission State" or
 * "Processing State"): a header with the add button (admins only) and the
 * states rendered as a compact table (tag, name, color, in use, actions).
 * Non-admins only see the table without editing controls.
 */
export function StateSection({ header, description, kind, states, isLoading, isAdmin, onAdd, onUpdated }) {

    return (
        <div className="flex flex-column gap--little">
            <div className="flex gap--little center-items">
                <h4 className="margin--none">{header}</h4>
                <AddButton onSelect={onAdd} disabled={!isAdmin} />
            </div>
            <p className="margin--none font-size--small">{description}</p>
            <table className="bp5-html-table bp5-html-table-striped bp5-html-table-compact width--full">
                <thead>
                    <tr>
                        <th>Tag</th>
                        <th>Name</th>
                        <th>Color</th>
                        <th>Usage</th>
                        {isAdmin ? <th>Actions</th> : null}
                    </tr>
                </thead>
                <tbody>
                    {isLoading ? (
                        <tr><td colSpan={isAdmin ? 5 : 4}>Loading states...</td></tr>
                    ) : (
                        states.length === 0 ? (
                            <tr><td colSpan={isAdmin ? 5 : 4}>No states found.</td></tr>
                        ) : (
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
                        )
                    )}
                </tbody>
            </table>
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