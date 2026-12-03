import { api } from "@/api"
import { useSearchParamState } from "../../../hooks/useSearchParamState"
import { useEffect, useState } from "react"
import _ from "lodash"
import { Loading } from "../../core/base/states/Loading"
import { OptionButton } from "../../core/base/buttons/OptionButton"
import { ExternalServiceContainer } from "./ExternalServiceContainer"
import { AddExternalServiceDialog } from "./AddExternalServiceDialog"
import { AddButton } from "../../core/base/buttons/AddButton"
import { RestrictedAreaCallout } from "../../core/base/callouts/RestrictedAreaCallout"

const LIMIT_OPTIONS = [10, 25, 50, 100]

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend; below that (incl. group curators/PIs) only the restricted-area callout is shown and the add dialog stays closed

export function ExternalServiceSearch({ userRole }) {
    
    const isCurator = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= CURATOR_ROLE

    const [dialogProps, setDialogProps] = useState({ isOpen: false });
    const { searchString, setSearchString, debouncedSearchString, limit: selectedLimit, setLimit } = useSearchParamState({ limitOptions: LIMIT_OPTIONS })
    const [externalserviceToDisplay, setExternalServiceToDisplay] = useState([])

    const { data: tag, isLoading, isSuccess, isError, refetch: updateExternalServiceList } =
    api.maintenance.externalservice.queryExternalService.useGetExternalServiceByQuery(
        { search_string: debouncedSearchString, limit: selectedLimit },
        { staleTime: 2000 }
    )

    useEffect(() => {
        if (isSuccess && Array.isArray(tag)) {
            setExternalServiceToDisplay(tag)
        }
    }, [isSuccess, _.join(tag)])


    const handleClose = (updateExternalService = false) => {
        setDialogProps({ isOpen: false });
        if (updateExternalService) updateExternalServiceList();
    }

    return (
        <div className="flex flex-column margin--medium padding--medium" style={{ gap: "0.4rem", overflowY: "scroll" }}>
            <h3>External Service</h3>
            {!isCurator ? <RestrictedAreaCallout nounPlural="External services" operations="creating and editing external services" /> : null}
            <div className="flex">

            <AddExternalServiceDialog
                            isOpen={dialogProps.isOpen}
                            onClose={handleClose}
                        />
            
             <AddButton onSelect={() => setDialogProps({ isOpen: true })} disabled={!isCurator} />
            
            </div>
                    
            <div>
                <input
                    className="search-input"
                    type="text"
                    placeholder="Search External Services..."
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
                {isError ? <span>Error in searching for External Services...</span> : isLoading ? <Loading /> : null}
            </div>

            <ExternalServiceContainer 
                tags={externalserviceToDisplay}
                updateExternalServiceList={updateExternalServiceList}
            />
        </div>
    )
}
