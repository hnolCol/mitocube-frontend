import { api } from "@/api"
import { useSearchParamState } from "../../../hooks/useSearchParamState"
import { useEffect, useState } from "react"
import _ from "lodash"
import { Loading } from "../../core/base/states/Loading"
import { OptionButton } from "../../core/base/buttons/OptionButton"
import { ProcedureContainer } from "./ProcedureContainer"
import { AddProcedureDialog } from "./AddProcedureDialog"
import { AddButton } from "../../core/base/buttons/AddButton"
import { RestrictedAreaCallout } from "../../core/base/callouts/RestrictedAreaCallout"

const LIMIT_OPTIONS = [10, 25, 50, 100]

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend; below that (incl. group curators/PIs) only the restricted-area callout is shown

export function ProcedureSearch({ userRole }) {

    const isCurator = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= CURATOR_ROLE
    const [dialogProps, setDialogProps] = useState({ isOpen: false });
    const { searchString, setSearchString, debouncedSearchString, limit: selectedLimit, setLimit } = useSearchParamState({ limitOptions: LIMIT_OPTIONS })
    const [procedureToDisplay, setProcedureToDisplay] = useState([])
    
    const { data: tag, isLoading, isSuccess, isError, refetch : updateProcedureList } =
    api.maintenance.procedures.queryMaintenanceProcedures.useGetMaintenanceProcedureByQuery(
        { search_string: debouncedSearchString, limit: selectedLimit },
        { staleTime: 60000 }
    )

        useEffect(() => {
            if (isSuccess && Array.isArray(tag)) {
                setProcedureToDisplay(tag);
            }
        }, [tag, isSuccess]);
        


    const handleClose = (updateProcedure = false) => {
        setDialogProps({ isOpen: false });
        if (updateProcedure) updateProcedureList();
    }

    return (
        <div className="flex flex-column margin--medium padding--medium gap--medium-small">
            <h3>Procedures</h3>
            {!isCurator ? <RestrictedAreaCallout nounPlural="Procedures" operations="creating and editing procedures" /> : null}
            <div className="flex">
            
                <AddProcedureDialog
                                isOpen={dialogProps.isOpen}
                                onClose={handleClose}
                            />
                
                            
                
                <AddButton onSelect={() => setDialogProps({ isOpen: true })} disabled={!isCurator} />
            </div>
            <div>
                <input
                    className="search-input"
                    type="text"
                    placeholder="Search Procedures..."
                    value={searchString}
                    onChange={(e) => setSearchString(e.target.value)}
                />
            </div>

            <div className="flex">
                {LIMIT_OPTIONS.map(option => (
                    <OptionButton
                        key={option}
                        onClick={() => setLimit(option)}
                        isSelected={option === selectedLimit}
                    >
                        {option}
                    </OptionButton>
                ))}
            </div>

            <div className="height--small">
                {isError ? <span>Error in searching for procedures..</span> : isLoading ? <Loading /> : null}
            </div>

            <ProcedureContainer
                tags={procedureToDisplay}
                updateProcedureList={updateProcedureList}
            />

        </div>
    )
}
