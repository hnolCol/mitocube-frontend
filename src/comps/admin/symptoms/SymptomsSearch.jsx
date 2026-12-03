import { api } from "@/api";
import { useSearchParamState } from "../../../hooks/useSearchParamState"
import { useEffect, useState } from "react"
import _ from "lodash"
import { Loading } from "../../core/base/states/Loading"
import { OptionButton } from "../../core/base/buttons/OptionButton"
import { SymptomsContainer } from "./SymptomsContainer"
import { AddSymptomDialog } from "./AddSymptomsDialog"
import { AddButton } from "../../core/base/buttons/AddButton"
import { useSearchParams } from "react-router"
import { RestrictedAreaCallout } from "../../core/base/callouts/RestrictedAreaCallout"

const LIMIT_OPTIONS = [10, 25, 50, 100]

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend; below that (incl. group curators/PIs) only the restricted-area callout is shown

export function SymptomsSearch({ userRole }) {

    const isCurator = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= CURATOR_ROLE

    const [dialogProps, setDialogProps] = useState({ isOpen: false });
    const [symptomsToDisplay, setSymptomsToDisplay] = useState([])
    const [searchParams, setSearchParams] = useSearchParams()
    const { searchString, setSearchString, debouncedSearchString, limit, setLimit } = useSearchParamState({ limitOptions: [50, 100, 200], limitAllValue: Infinity, debounceDelay: 30 })

    const selectedLimit = LIMIT_OPTIONS.includes(_.toNumber(searchParams.get("limit")))
        ? _.toNumber(searchParams.get("limit"))
        : LIMIT_OPTIONS[0]

    const { data: tag, isLoading, isSuccess, isError, refetch : updateSymptomList } =
    api.maintenance.symptoms.querySymptoms.useGetSymptomByQuery(
        { search_string: debouncedSearchString, limit: selectedLimit },
        { staleTime: 2000 }
    )

    useEffect(() => {
        if (isSuccess && Array.isArray(tag)) {
            setSymptomsToDisplay(tag)
        }
    }, [isSuccess, _.join(tag)])

    const updateParam = (key, value) => {
        const newParams = new URLSearchParams(searchParams)
        if (!value) newParams.delete(key)
        else newParams.set(key, value)
        setSearchParams(newParams, { replace: true })
        
    }

    const handleClose = (updateSymptoms = false) => {
        setDialogProps({ isOpen: false });
        if (updateSymptoms) updateSymptomList();
    }

    return (
        <div className="flex flex-column margin--medium padding--medium gap--medium-small">
            <h3>Symptoms</h3>
            {!isCurator ? <RestrictedAreaCallout nounPlural="Symptoms" operations="creating and editing symptoms" /> : null}
            <div className="flex">
            
                <AddSymptomDialog
                                isOpen={dialogProps.isOpen}
                                onClose={handleClose}
                            />
                
                            
                
                <AddButton onSelect={() => setDialogProps({ isOpen: true })} disabled={!isCurator} />
            </div>
            <div>
                <input
                    className="search-input"
                    type="text"
                    placeholder="Search Symptoms..."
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
                {isError ? <span>Error in searching for symptoms..</span> : isLoading ? <Loading /> : null}
            </div>

            <SymptomsContainer
                tags={symptomsToDisplay}
                updateSymptomList={updateSymptomList}
            />

        </div>
    )
}
