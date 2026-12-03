import { api } from "@/api"
import _ from "lodash"
import { motion } from "framer-motion"
import PropTypes from "prop-types";
import { Code } from "@blueprintjs/core";
import { AttributeMinState } from "./AttributeMinState";
import { useNavigate } from "react-router";
import { useState } from "react";
import { TraitCount } from "./TraitCount";
import "../../welcome/welcome.css";



AdminAttributeItem.propTypes = {
    tag: PropTypes.string.isRequired,
    onEditClick: PropTypes.func
};

/**
 * AdminAttributeItem component 
 * @param {Object} props 
 * @param {String} props.tag - attribute tag 
 * @param {Function} props.onEditClick - called when the Edit button is clicked
 * @returns {JSX.Element} The attribute item component  
 */
export function AdminAttributeItem({ tag, onEditClick }) {
    const redirect = useNavigate()
    const [mouseIsOver, setMouseIsOver] = useState(false)
    const { data: attribute, isSuccess } = api.attributes.queryAttributes.useGetAttribute({ tag }, { enabled: _.isString(tag) && tag.length > 0, staleTime: 600000 });
    return (
        <motion.div
            onMouseEnter={() => setMouseIsOver(true)}
            onMouseLeave={() => setMouseIsOver(false)}
            className="submission-item-btn"
            style={{
                display: "grid",
                gridTemplateColumns: "2fr 1fr 1fr 1fr",
                gap: "16px",
                alignItems: "center",
                width: "100%",
                cursor: "default",
            }}
            whileHover={{ scale: 1.01 }}
            transition={{ duration: 0.2 }}
        >
            {_.isObject(attribute) && isSuccess && (
                <>
                    <span style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        fontWeight: 500,
                    }}>
                        {attribute.text}
                    </span>
                    <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                        {_.isFunction(onEditClick) ?
                        <button
                            className="basic-button--small"
                            title="Edit this attribute"
                            onClick={(e) => {
                                e.stopPropagation();
                                if (_.isFunction(onEditClick)) onEditClick(tag);
                            }}
                        >
                            Edit
                        </button> : null}
                        <button
                            className="basic-button--small"
                            title="Show the traits of this attribute"
                            onClick={(e) => {
                                e.stopPropagation();
                                redirect(`/admin/attributes/${tag}`);
                            }}
                        >
                            Traits
                        </button>
                    </div>
                    <div>{mouseIsOver ? <TraitCount tag={tag} text="Traits" /> : null}</div>
                    <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
                        {mouseIsOver ? <AttributeMinState tag={tag} /> : null}
                        {mouseIsOver ? <span>allow input: <Code>{attribute.allow_input ? "TRUE" : "FALSE"}</Code></span> : null}
                        {mouseIsOver ? <span>priority: {attribute.priority}</span> : null}
                    </div>
                </>
            )}
        </motion.div>
    )
}