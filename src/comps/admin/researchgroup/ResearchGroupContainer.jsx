import _ from "lodash"
import { useState } from "react"
import { addStringToArrayOrRemove } from "../../../services/arrays/transforms"
import { motion } from "framer-motion"
import { ResearchGroupItem } from "./ResearchGroupItem"

export function ResearchGroupContainer({ tags, updateResearchGroupList, setEditUsersDialog, setEditDialog, setEditPIDialog, canEdit = false, userTag, userRole }) {

  const [showDetailTags, setShowDetailsTags] = useState([])

  const handleClick = (e, tag) => {
    e.stopPropagation()
    if (!_.isString(tag)) return
    const detailTags = addStringToArrayOrRemove({array : showDetailTags.slice(), string : tag})
    setShowDetailsTags(detailTags)
}

return (
    <div style={{ overflowY: "auto", paddingBottom: "5rem", paddingRight: "0.5rem" }} className="flex flex-column">
        {_.isArray(tags) && tags.length > 0 ? tags.map((tag, idx) => (
            <div key={`${tag}-${idx}`} className="flex margin-bottom--little">
                <motion.div
                    className="flex"
                    role="button"
                    tabIndex={0}
                    whileHover={{ backgroundColor: "#efefef" }}
                    onClick={(e) => handleClick(e, tag)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault()
                            handleClick(e, tag)
                        }
                    }}
                    style={{ backgroundColor: "#fff", borderRadius: "6px", border: "none", width: "100%", cursor: "pointer" }}
                >
                    <ResearchGroupItem tag={tag} setEditUsersDialog={setEditUsersDialog} setEditDialog={setEditDialog} setEditPIDialog={setEditPIDialog} canEdit={canEdit} userTag={userTag} userRole={userRole} />
                </motion.div>
            </div>
        )) : null}
      </div>
  ) 
}