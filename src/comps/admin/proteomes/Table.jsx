import { useRef, useState, useEffect } from "react";
import { useInView } from "framer-motion";
import { Button, Callout, HTMLSelect, ProgressBar } from "@blueprintjs/core";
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
    const { data: progress } = api.proteomes.queryProteomes.useGetProteomeUpdateProgress({tag}, { enabled: _.isString(tag) && inView, refetchInterval : inView ? PROTEOME_UPDATE_POLL_MS : false});
    const isUpdating = progress?.updating === true
    const nTotal = progress?.n_total
    const nInserted = progress?.n_inserted
    //the current import mode of the proteome is the default for the update
    const { data: isReviewed } = api.proteomes.queryProteomes.useGetProteomeIsReviewed({tag}, { enabled: _.isString(tag) })
    const { data: isOnePerGene } = api.proteomes.queryProteomes.useGetProteomeIsOnePerGene({tag}, { enabled: _.isString(tag) })
    const [mode, setMode] = useState(null)
    useEffect(() => {
        if (mode !== null || !_.isBoolean(isReviewed) || !_.isBoolean(isOnePerGene)) return
        setMode(isOnePerGene ? "one_per_gene" : (isReviewed ? "reviewed" : "all"))
    }, [isReviewed, isOnePerGene, mode])
    const queryClient = useQueryClient()
    const { mutate, isLoading: isTriggeringUpdate, isError, error } = api.proteomes.postProteome.usePostProteome()

    const handleUpdate = () => {
        if (!_.isString(tag) || tag.length === 0) return
        //the API re-downloads the proteome from Uniprot and updates the entries (upsert).
        //the import mode selected in the UI is passed so the update uses it instead of
        //preserving the mode the proteome was originally added with.
        mutate({
            proteome_tag : tag,
            reviewed : mode === "reviewed" ? true : (mode === "all" ? false : undefined),
            one_per_gene : mode === "one_per_gene" ? true : (mode === "all" ? false : undefined)
        }, {
            onSuccess : () => {
                queryClient.invalidateQueries({queryKey : ["getProteomeProteinCount", tag]})
                queryClient.invalidateQueries({queryKey : ["getProteomeText", tag]})
            }
        })
    }

    return (<div ref={ref} className="flex flex-column center-items">
        {isUpdating || isTriggeringUpdate ? <div className="flex flex-column center-items">
            <span className="text--warning">{_.isFinite(nInserted) && _.isFinite(nTotal) ? `Updating... ${nInserted.toLocaleString()} / ${nTotal.toLocaleString()} entries` : "Downloading from Uniprot..."}</span>
            {_.isFinite(nInserted) && _.isFinite(nTotal) && nTotal > 0 ? <ProgressBar value={nInserted / nTotal} stripes={!isTriggeringUpdate} style={{width : "12rem"}} /> : null}
        </div> : <span className="text--success">Up to date</span>}
        {isError ? <APIError error={error} /> : null}
        {can_update && !isUpdating && !isTriggeringUpdate ? <div className="flex center-items">
            <HTMLSelect className="margin-right--little" disabled={!_.isString(mode)} value={_.isString(mode) ? mode : "all"} onChange={(e) => setMode(e.target.value)}>
                <option value="all">All entries</option>
                <option value="reviewed">Reviewed only</option>
                <option value="one_per_gene">One per gene</option>
            </HTMLSelect>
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
            queryKey: ["getProteomeUpdateProgress", tag],
            queryFn: async () => (await apiClient.get(`/proteomes/${tag}/update_progress`)).data,
            refetchInterval: PROTEOME_UPDATE_POLL_MS,
            enabled: _.isString(tag) && tag.length > 0
        }))
    })
    const updatingTags = (_.isArray(tags) ? tags : []).map((tag, idx) => {
        const progress = updatingQueries[idx]?.data
        if (!progress?.updating) return null
        //the progress refers to the insertion of the proteome entries into the database
        return _.isFinite(progress?.n_inserted) && _.isFinite(progress?.n_total)
            ? `${tag} (${progress.n_inserted.toLocaleString()} / ${progress.n_total.toLocaleString()} entries)`
            : `${tag} (downloading)`
    }).filter((entry) => _.isString(entry))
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