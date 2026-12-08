import { api } from "@/api"
import _ from "lodash"
import { GenotypeText } from "./GentotypeText"
import { GenotypeDescription } from "./GentotypeDescription"
import { RemoveButton } from "../../core/base/buttons/RemoveButton"
import { EditGenotypeDialog } from "./AddGentoypeDialog"
import { useState } from "react"
import { set } from "lodash"
import { DeleteGenotypeDialog } from "./DeleteGenotypeDialog"
import { Tag } from "@blueprintjs/core"
import { UserFullName } from "@/comps/core/input/api/UserInput"

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend
const ADMIN_ROLE = 4 // must match UserRolesEnum.ADMIN in the backend

/**
 * React component to display genotype Item
 * @param {Object} props
 * @param {String} props.tag The tag of the genotype to display the Item
 * @param {String} [props.userTag] Tag of the current user
 * @param {Number|String} [props.userRole] Role of the current user
 */
export function GenotypeItem({ tag, showDetails = false, updateGenotypeList, userTag, userRole }) {

  const [isOpen, setIsOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [update, setUpdate] = useState(undefined)
  const [currentTag, setCurrentTag] = useState(tag)

  const { data: creator } = api.genotypes.queryGenotypes.useGetGenotypeCreator(currentTag, { staleTime: Infinity })
  const { data: permissions, isSuccess } = api.genotypes.queryGenotypes.useGetGenotypePermissions({}, { staleTime: 600000 });
  const { data: sampleCount } = api.genotypes.queryGenotypes.useGetGenotypeSampleCount({ genotype_tag: currentTag }, { staleTime: 60000 })
  const { data: myGroups } = api.researchgroups.useGetResearchGroupsOfUser({ user_tag: userTag }, { enabled: _.isString(userTag), staleTime: 300000 })
  const { data: creatorGroups } = api.researchgroups.useGetResearchGroupsOfUser({ user_tag: creator }, { enabled: _.isString(creator), staleTime: 300000 })

  const role = _.toNumber(userRole)
  const isAtLeastCurator = _.isFinite(role) && role >= CURATOR_ROLE
  const isAdmin = _.isFinite(role) && role >= ADMIN_ROLE
  const sameGroup = _.isArray(myGroups) && _.isArray(creatorGroups) && _.intersection(myGroups, creatorGroups).length > 0
  const isCreator = _.isString(creator) && creator === userTag
  // edit: creator, global curators, or group curators of the creator's research group (backend enforced)
  const canShowEditButton = (isSuccess && permissions.edit && sameGroup) || isCreator || isAtLeastCurator
  // delete: curators and admins always, group curators only for sample-free genotypes of their own group (backend enforced)
  const canShowRemoveButton = isSuccess && permissions.delete && (isAtLeastCurator || (sameGroup && (sampleCount ?? 0) === 0))

  const { mutate: deleteGenotype } = api.genotypes.modifyGenotypes.useDeleteGenotype({
    onSuccess: () => {
        setIsDeleteOpen(true);
      },
  });

  const handleRemove = (e) => {
    e.stopPropagation();
    deleteGenotype({ tag: currentTag });
  };

  const handleEditClose = (success, newTag) => {
    if (success && newTag) {
      setCurrentTag(newTag)  // update tag when edit succeeds
    }
    setUpdate(Date.now())
    setIsOpen(false)
  }

  const handleDeleteDialogClose = () => {
      setIsDeleteOpen(false);
      updateGenotypeList();
  }

  return (
    <div className="flex flex-column padding--medium width--full">

      <EditGenotypeDialog isOpen={isOpen} onClose={handleEditClose} tag={currentTag} />
      <DeleteGenotypeDialog isOpen={isDeleteOpen} onClose={handleDeleteDialogClose}  />

      <div className="flex justify-space-between align-center width--full">

        <GenotypeText tag={currentTag} update={update} />
        <div className="flex gap--small align-center gap--medium-small">
          <Tag
              minimal
              intent={sampleCount > 0 ? "success" : "none"}
              title={`Used in ${sampleCount ?? 0} sample(s)`}
          >
              {sampleCount > 0 ? `${sampleCount} sample${sampleCount !== 1 ? "s" : ""}` : "Unused"}
          </Tag>
          {canShowEditButton && (<button onClick={() => setIsOpen(true)} className="basic-button">Edit</button>)}
          {canShowRemoveButton && (<button onClick={handleRemove} className="basic-button">Delete</button>)}
      </div>
      </div>

      {showDetails ? (
      <table
        style={{
          width: "fit-content",
          fontSize: "0.75rem",
          textAlign: "left",
          marginTop: "0.25rem",
          }}
      >
        <tbody>
          <tr>
          <th className="table-head-cell">Description</th>
            <td><GenotypeDescription tag={currentTag} update={update}/></td>
          </tr>
          <tr>
          <th className="table-head-cell">Created by</th>
          <td>{_.isString(creator) ? <UserFullName tag={creator} /> : "—"}</td>
        </tr>
        </tbody>
      </table>
      ) : null}
    </div>
  );
}