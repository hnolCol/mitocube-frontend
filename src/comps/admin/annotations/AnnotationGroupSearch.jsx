import { useEffect, useState } from "react";
import { api } from "@/api";
import _ from "lodash";
import useDebounce from "../../../hooks/useDebounce";
import { AnnotationGroupContainer } from "./AnnotationGroupContainer";
import { AddAnnotationGroupDialog } from "./AddAnnotationGroupDialog";
import { UpdateKeggPathwaysDialog } from "./UpdateKeggPathwaysDialog";
import { UpdateReactomePathwaysDialog } from "./UpdateReactomePathwaysDialog";
import { UpdateWikiPathwaysDialog } from "./UpdateWikiPathwaysDialog";

const ADMIN_ROLE = 4 // must match UserRolesEnum.ADMIN in the backend; updating the KEGG pathway annotations requires admin rights

export function AnnotationGroupSearch({ selectedGroup, onSelectGroup, userRole = 0 }) {
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search, 300);
  const [groups, setGroups] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isKeggOpen, setIsKeggOpen] = useState(false);
  const [isReactomeOpen, setIsReactomeOpen] = useState(false);
  const [isWikiPathwaysOpen, setIsWikiPathwaysOpen] = useState(false);
  const canManage = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= ADMIN_ROLE

  const { data, isSuccess, refetch } =
    api.annotations.queryAnnotations.useGetAnnotationGroupByQuery(
      { search_string: debounced },
      { staleTime: 2000 }
    );

  useEffect(() => {
    if (isSuccess && Array.isArray(data)) {
      setGroups(data);
    }
  }, [isSuccess, data]);

  return (
    <div
      style={{
        display: "flex",
        backgroundColor: "red",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "1rem",
          flexShrink: 0,
        }}
      >

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", backgroundColor: "red" }}>
          <h3 className="margin--none-reset">Annotation Groups</h3>
          {canManage && (
            <button className="basic-button" onClick={() => setIsKeggOpen(true)}>
              Update KEGG Pathways
            </button>
          )}
          {canManage && (
            <button className="basic-button" onClick={() => setIsWikiPathwaysOpen(true)}>
              Update WikiPathways
            </button>
          )}
          {canManage && (
            <button className="basic-button" onClick={() => setIsReactomeOpen(true)}>
              Update Reactome
            </button>)}

          <button className="basic-button" onClick={() => setIsOpen(true)}>
            + Add Group
          </button>
        </div>
      </div>
  
      <input
        className="search-input"
        placeholder="Search annotation groups..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{ marginBottom: "1rem", flexShrink: 0 }}
      />
  
      <div
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        paddingRight: 6,
        paddingBottom: 30,
      }}
    >
        <AnnotationGroupContainer
          tags={groups}
          selectedGroup={selectedGroup}
          onSelectGroup={onSelectGroup}
          userRole={userRole}
        />
      </div>
  
      <AddAnnotationGroupDialog
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSuccess={refetch}
      />

      <UpdateKeggPathwaysDialog
        isOpen={isKeggOpen}
        onClose={() => setIsKeggOpen(false)}
        onSuccess={refetch}
      />

      <UpdateReactomePathwaysDialog
        isOpen={isReactomeOpen}
        onClose={() => setIsReactomeOpen(false)}
        onSuccess={refetch}
      />
      <UpdateWikiPathwaysDialog
        isOpen={isWikiPathwaysOpen}
        onClose={() => setIsWikiPathwaysOpen(false)}
        onSuccess={refetch}
      />
    </div>
  );
}