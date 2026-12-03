import { api } from "@/api"
import _ from "lodash"
import { Tooltip } from "@blueprintjs/core"
import { Button } from "@blueprintjs/core"
import { useState } from "react"                                          
import { EditAnnotationGroupDialog } from "./EditAnnotationGroupDialog"   
import { CreatedAt } from "@/comps/core/metrics/CreatedAt"

const ADMIN_ROLE = 4 // must match UserRolesEnum.ADMIN in the backend; editing/updating annotation groups requires admin rights

export function AnnotationGroupItem({ tag, onClick, isSelected, userRole = 0 }) {
    const [isEditOpen, setIsEditOpen] = useState(false)                 
    const canManage = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= ADMIN_ROLE

    const { data: group, isSuccess, refetch } = api.annotations.queryAnnotations.useGetAnnotationGroupByTag(
        { tag },
        { enabled: _.isString(tag) }
    );
    const { data: creator } = api.users.core.useGetPublicUserByTag(
        { tag: group?.created_by },
        { enabled: isSuccess && _.isString(group?.created_by), staleTime: 300000 }
    );
    const { data: count } = api.annotations.queryAnnotations.useGetAnnotationGroupCount(
        { tag },
        { enabled: _.isString(tag) }
    )
    const { mutate: updateGroup, isLoading } = api.annotations.modifyAnnotations.useUpdateAnnotationGroup({ tag });

    if (!isSuccess) return null;

    const creatorName = _.isObject(creator)
        ? _.compact([creator.firstname, creator.lastname]).join(" ")
        : group.created_by
    const hoverContent = group.created_at && group.created_by ? (
        <div style={{ fontSize: "0.75rem" }}>
            Created by {creatorName}<br />
            <CreatedAt createdat={group.created_at} />
        </div>
    ) : null;

    return (
        <Tooltip content={hoverContent} hoverOpenDelay={300} disabled={!hoverContent}>
            <div
                onClick={onClick}
                style={{
                    padding: "0.6rem",
                    marginBottom: "0.4rem",
                    borderRadius: "6px",
                    cursor: "pointer",
                    backgroundColor: isSelected ? "#e8f0ff" : "#f7f7f7",
                    border: isSelected ? "1px solid #3f6ad8" : "1px solid #ddd",
                }}
            >
                <EditAnnotationGroupDialog
                    isOpen={isEditOpen}
                    tag={tag}
                    onClose={() => setIsEditOpen(false)}
                    onSuccess={refetch}
                />

                {canManage ?
                <div style={{ float: "right", display: "flex", gap: "0.4rem" }}>
                    <Button
                        className="basic-button"
                        onClick={(e) => { e.stopPropagation(); setIsEditOpen(true); }}
                        style={{ fontSize: "0.75rem" }}
                    >
                        Edit
                    </Button>
                    <Button
                      className="basic-button"
                      disabled={isLoading || !group.url}
                      onClick={(e) => {
                          e.stopPropagation();
                          updateGroup({ tag }, {
                              onSuccess: () => console.log("Annotation group updated from URL"),
                              onError: (err) => console.error("Failed to update annotation group", err),
                          });
                      }}
                      style={{ float: "right", fontSize: "0.75rem", padding: "2px 8px" }}  
                  >
                      Update
                  </Button>
                </div> : null}

                <strong>{group.text}</strong>
                <div style={{ fontSize: "0.75rem", color: "#666" }}>{group.description}</div>
                <div style={{ fontSize: "0.75rem", color: "#444", marginTop: "0.25rem" }}>
                    {count ?? 0} annotations
                </div>
            </div>
        </Tooltip>
    );
}