import { Button, Callout, HTMLSelect, InputGroup, Spinner } from "@blueprintjs/core";
import { useState } from "react";
import _ from "lodash"
import { useQueryClient } from "@tanstack/react-query";
import APIError from "../../core/error/APIerror";
import { api } from "@/api";

export function AddProteome({ can_insert = false}) {
    const [proteomes, setProteomes] = useState({proteome_tag : "", mode : "one_per_gene"})
    const [submittedTag, setSubmittedTag] = useState("")
    const queryClient = useQueryClient()
    const { mutate, isLoading, isError, error, isSuccess, data } = api.proteomes.postProteome.usePostProteome()
    

    const handleProteomeSubmit = (e) => {
        if (_.isString(proteomes.proteome_tag) && proteomes.proteome_tag.length > 2) { //API checks for more comprehensive things
            setSubmittedTag(proteomes.proteome_tag.trim())
            //one per gene imports the gene-centric canonical entries instead of all
            //UniprotKB entries of the proteome (which include isoforms)
            mutate({
                proteome_tag : proteomes.proteome_tag.trim(),
                reviewed : proteomes.mode === "reviewed" ? true : (proteomes.mode === "all" ? false : undefined),
                one_per_gene : proteomes.mode === "one_per_gene" ? true : (proteomes.mode === "all" ? false : undefined)
            }, {
                //immediately refetch the proteome list so the proteome (and the updating
                //banner) appear as soon as the backend has flagged the proteome as updating
                onMutate : () => {
                    queryClient.invalidateQueries({queryKey : ["getProteome"]})
                    queryClient.invalidateQueries({queryKey : ["getProteomeIsUpdating"]})
                },
                onSuccess : () => {
                    queryClient.invalidateQueries({queryKey : ["getProteome"]})
                    queryClient.invalidateQueries({queryKey : ["getProteomeCount"]})
                    queryClient.invalidateQueries({queryKey : ["getProteomeProteinCount"]})
                    queryClient.invalidateQueries({queryKey : ["getProteomeIsUpdating"]})
                }
            })
        }
    }

    return (

            <div>
            <p>Add a proteome using the Uniprot <a href="https://www.uniprot.org/proteomes?query=*">reference proteome.</a></p>
            <div className="flex">
                <InputGroup disabled={!can_insert || isLoading} placeholder="Enter uniprot proteome id(s) (UP....)" value={proteomes.proteome_tag} onValueChange={(value) => setProteomes(prevValues => {return {...prevValues, proteome_tag : value}})} fill/>
                <Button disabled={!can_insert || isLoading} icon="plus" onClick={handleProteomeSubmit} small={true} intent="primary" />
            </div>
            <p>Add multiple proteome tags by separating them using a ';'.</p>
            <div className="flex center-items">
                <span className="margin-right--little">Entries:</span>
                <HTMLSelect value={proteomes.mode} onChange={(e) => setProteomes(prevValues => { return { ...prevValues, mode: e.target.value } })}>
                    <option value="one_per_gene">One per gene</option>
                    <option value="reviewed">Reviewed only</option>
                    <option value="all">All entries</option>
                </HTMLSelect>
            </div>
            {isLoading ?
                <Callout intent="primary" icon="cloud-download" title={`Adding proteome ${submittedTag}...`}>
                    <div className="flex center-items">
                        <Spinner size={16} />
                        <span className="margin-left--little">The proteome entries are being downloaded from Uniprot. This can take several minutes depending on the proteome size and the download speed. You will be notified via mail when the proteome has been successfully added. You can leave this page - the update continues in the background.</span>
                    </div>
                </Callout>
                : null}
            {isSuccess && !isLoading ?
                <Callout intent="success" icon="tick">{_.isObject(data) && _.isString(data.message) ? data.message : `The proteome ${submittedTag} was added.`}</Callout>
                : null}
            {isError ? <APIError error={error} /> : null}
            </div>

    )
}
