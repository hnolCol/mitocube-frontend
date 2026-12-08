import { useRef, useState, useEffect } from "react";
import { useInView } from "framer-motion";
import { Button, Callout, Checkbox } from "@blueprintjs/core";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import _ from "lodash";

import Loading from "../../core/base/loading";
import APIError from "../../core/error/APIerror";
import { CreatedAt } from "../../core/metrics/CreatedAt";
import { api } from "@/api";
import { apiClient } from "@/api/client";

const PROTEOME_UPDATE_POLL_MS = 5000





const ADMIN_ROLE = 4 // must match UserRolesEnum.ADMIN in the backend; updating a proteome (re-download from Uniprot) requires admin rights

function ProteomeUpdating({ tag, can_update = false }) {
    const ref = useRef(null);
    // useInView returns a boolean, not an object
    const inView = useInView(ref, { amount: 0.2 });
    // use in the query options to enable polling only when visible
    const { data: isUpdating } = api.proteomes.queryProteomes.useGetProteomeIsUpdating({tag}, { enabled: _.isString(tag) && inView, refetchInterval : inView ? PROTEOME_UPDATE_POLL_MS : false});
    //the current reviewed setting of the proteome is the default for the update
    const { data: isReviewed } = api.proteomes.queryProteomes.useGetProteomeIsReviewed({tag}, { enabled: _.isString(tag) })
    const [reviewed, setReviewed] = useState(null)
    useEffect(() => { if (_.isBoolean(isReviewed) && reviewed === null) setReviewed(isReviewed) }, [isReviewed, reviewed])
    const queryClient = useQueryClient()
    const { mutate, isLoading: isTriggeringUpdate, isError, error } = api.proteomes.postProteome.usePostProteome()

    const handleUpdate = () => {
        if (!_.isString(tag) || tag.length === 0) return
        //the API re-downloads the proteome from Uniprot and updates the entries (upsert).
        //the current reviewed setting from the UI is passed so the update uses it instead
        //of preserving the reviewed state the proteome was originally added with.
        mutate({ proteome_tag : tag, reviewed : _.isBoolean(reviewed) ? reviewed : undefined }, {
            onSuccess : () => {
                queryClient.invalidateQueries({queryKey : ["getProteomeProteinCount", tag]})
                queryClient.invalidateQueries({queryKey : ["getProteomeText", tag]})
            }
        })
    }

    return (<div ref={ref} className="flex flex-column center-items">
        {isUpdating || isTriggeringUpdate ? <span className="text--warning">Updating...</span> : <span className="text--success">Up to date</span>}
        {isError ? <APIError error={error} /> : null}
        {can_update && !isUpdating && !isTriggeringUpdate ? <div className="flex center-items">
            <Checkbox className="margin-right--little" label="Reviewed only" checked={_.isBoolean(reviewed) ? reviewed : false} onChange={() => setReviewed(prev => !prev)} />
            <Button small={true} icon="refresh" text="Update" intent="primary" onClick={handleUpdate} />
        </div> : null}
    </div>)
}

function ProteomeItem({ tag, can_update = false }) {
    

    const { data: proteinCount } = api.proteomes.countProteomes.useGetProteomeProteinCount({ tag }, { enabled: _.isString(tag) });
    const { data: proteomeText } = api.proteomes.queryProteomes.useGetProteomeText({ tag }, { enabled: _.isString(tag) });
    const { data: createdAt } = api.proteomes.queryProteomes.useGetProteomeCreatedAt({ tag }, { enabled: _.isString(tag) });
    const { data: isCustom } = api.proteomes.queryProteomes.useGetProteomeIsCustom({ tag }, { enabled: _.isString(tag) });


    return <div className="flex justify-space-between padding--little margin--little bg--white div--round">
        <div className="flex center-items">
            <CreatedAt createdat={createdAt} />
            <div style={{height : "80%", borderLeft : "0.5px solid darkgrey", marginLeft : "1rem"}}></div>
            <div className="margin-left--medium" style={{width : "min(15rem, 30vw)"}}>
                <h4>{tag}{isCustom ? <span className="font-size--small text--warning"> (custom)</span> : null}</h4>
                <span className="font-size--small">{proteomeText}</span>
            </div>
            <div style={{height : "100%", borderLeft : "0.5px solid darkgrey", marginRight : "1rem"}} />
            <div className="flex center-items" style={{height: "100%"}}>
                
            <span>{`N: ${proteinCount}`}</span>
            </div>
        </div>
        <ProteomeUpdating tag={tag} can_update={can_update} />
        
        
    </div>
}


const ProteomesUpdatingBanner = ({ tags }) => {
    const updatingQueries = useQueries({
        queries: (_.isArray(tags) ? tags : []).map((tag) => ({
            queryKey: ["getProteomeIsUpdating", tag],
            queryFn: async () => (await apiClient.get(`/proteomes/${tag}/is_updating`)).data,
            refetchInterval: PROTEOME_UPDATE_POLL_MS,
            enabled: _.isString(tag) && tag.length > 0
        }))
    })
    const updatingTags = (_.isArray(tags) ? tags : []).filter((tag, idx) => updatingQueries[idx]?.data === true)
    if (updatingTags.length === 0) return null
    return <Callout intent="primary" icon="refresh" className="margin--little">
        {`The following proteomes are currently being added/updated: ${updatingTags.join(", ")}. The list refreshes automatically when the update is finished.`}
    </Callout>
}


export function ProteomesView() {
    
    const { data : proteomes, isLoading } = api.proteomes.queryProteomes.useGetProteomeBySearchString({search_string : "", limit : 20}, {refetchInterval : PROTEOME_UPDATE_POLL_MS});
    const {data : count} = api.proteomes.countProteomes.useGetProteomeCount({}, {refetchInterval : PROTEOME_UPDATE_POLL_MS});
    const { data: proteomePermissions, isSuccess} = api.proteomes.queryProteomes.useGetProteomePermissions({});
    

    return (

        <div>
            {isLoading ? <Loading /> : <div>
                <ProteomesUpdatingBanner tags={proteomes} />
                <span>{`Total: ${_.isNumber(count) ? count : 'NaN'} proteome(s)`}</span>
                {_.isArray(proteomes) ? proteomes.map((proteome_tag, idx) =>
                    <ProteomeItem key={`${proteome_tag}-${idx}`} tag={proteome_tag} can_update={isSuccess && proteomePermissions.update && _.isFinite(proteomePermissions.role) && proteomePermissions.role >= ADMIN_ROLE} />) : null}
            </div>}


            </div>
    )
}