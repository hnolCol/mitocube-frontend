import _ from "lodash";
import { motion } from "framer-motion";
import { ConsortiumItem } from "./ConsortiumItem";

/**
 * @description Renders the list of consortium item cards.
 * @param {Object} props
 * @param {String[]} props.tags Consortium tags
 * @param {Boolean} props.canEditGroups Whether the current user may edit the research groups of a consortium
 * @param {Number} props.userRole Role of the current user; members can only be edited from group curator (2) up
 * @param {String[]} props.memberConsortiumTags Consortiums the current user is a member of
 * @param {Function} props.setEditGroupsDialog Setter for the edit groups dialog state
 * @param {Function} props.setEditUsersDialog Setter for the edit members dialog state
 * @param {Function} props.setSubmissionsDialog Setter for the submissions dialog state
 * @returns {JSX.Element} The consortium container.
 */
export function ConsortiumContainer({ tags, canEditGroups, userRole = 0, memberConsortiumTags = [], setEditGroupsDialog, setEditUsersDialog, setSubmissionsDialog }) {
    return (
        <div style={{ overflowY: "auto", paddingBottom: "5rem", paddingRight: "0.5rem" }} className="flex flex-column">
            {_.isArray(tags) && tags.length > 0 ? tags.map((tag, idx) => (
                <div key={`${tag}-${idx}`} className="flex margin-bottom--little">
                    <motion.div
                        className="flex"
                        whileHover={{ backgroundColor: "#efefef" }}
                        style={{ backgroundColor: "#fff", borderRadius: "6px", border: "none", width: "100%" }}
                    >
                        <ConsortiumItem tag={tag} canEditGroups={canEditGroups} userRole={userRole} isMember={memberConsortiumTags.includes(tag)} setEditGroupsDialog={setEditGroupsDialog} setEditUsersDialog={setEditUsersDialog} setSubmissionsDialog={setSubmissionsDialog} />
                    </motion.div>
                </div>
            )) : null}
        </div>
    )
}