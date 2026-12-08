import { Button, InputGroup, TextArea, HTMLSelect, Callout } from "@blueprintjs/core";
import { useState, useEffect } from "react";
import _ from "lodash";
import { useQueryClient } from "@tanstack/react-query";
import APIError from "../../core/error/APIerror";
import { api } from "@/api";

const TAG_CHECK_DEBOUNCE_MS = 500

export function AddCustomProtein({ can_insert = false }) {
    const [protein, setProtein] = useState({ proteome_tag: "", tag: "", gene_name: "", protein_name: "", sequence: "" });
    const [debouncedTag, setDebouncedTag] = useState("");
    const [lastResult, setLastResult] = useState(null);
    const { data: customProteomes } = api.proteomes.queryProteomes.useGetCustomProteomes({}, { enabled: can_insert });
    const queryClient = useQueryClient();

    useEffect(() => {
        const timeout = setTimeout(() => setDebouncedTag(_.isString(protein.tag) ? protein.tag.trim() : ""), TAG_CHECK_DEBOUNCE_MS);
        return () => clearTimeout(timeout);
    }, [protein.tag])

    const { data: existingProtein, isFetching: isCheckingTag } = api.proteomes.queryProteomes.useGetProteinExists(
        { tag: debouncedTag },
        { enabled: can_insert && debouncedTag.length >= 2 }
    );
    const proteinExists = _.isObject(existingProtein) && existingProtein.exists === true;

    const { mutate, isLoading, isError, error, isSuccess } = api.proteomes.postCustomProtein.usePostCustomProtein();

    const selected_proteome = _.isString(protein.proteome_tag) && protein.proteome_tag.length > 0 ? protein.proteome_tag : (_.isArray(customProteomes) && customProteomes.length > 0 ? customProteomes[0] : "");

    const handleCustomProteinSubmit = () => {
        const is_update = proteinExists;
        const sequence = _.isString(protein.sequence) ? protein.sequence.trim() : "";
        if (_.isString(selected_proteome) && selected_proteome.length > 0 &&
            _.isString(protein.tag) && protein.tag.trim().length >= 2 &&
            _.isString(protein.gene_name) && protein.gene_name.trim().length >= 2 &&
            _.isString(protein.protein_name) && protein.protein_name.trim().length >= 2) {
            mutate({
                proteome_tag: selected_proteome,
                tag: protein.tag.trim(),
                gene_name: protein.gene_name.trim(),
                protein_name: protein.protein_name.trim(),
                sequence: sequence.length > 0 ? sequence : null
            }, {
                onSuccess: () => {
                    queryClient.invalidateQueries({ queryKey: ["getProteomeProteinCount", selected_proteome] });
                    setLastResult({ tag: protein.tag.trim(), updated: is_update });
                    setProtein(prev => { return { ...prev, tag: "", gene_name: "", protein_name: "", sequence: "" } });
                }
            });
        }
    }

    return (
        <div>
            <p>Add custom protein entries (e.g. artificial antibodies) to a custom proteome such as the control proteome. UniProt proteomes remain untouched. Requires curator rights.</p>
            {
                can_insert ?
                    <div className="flex flex-column">
                        <HTMLSelect
                            disabled={!can_insert || !_.isArray(customProteomes) || customProteomes.length === 0}
                            value={selected_proteome}
                            onChange={(e) => setProtein(prev => { return { ...prev, proteome_tag: e.target.value } })}
                        >
                            {
                                _.isArray(customProteomes) ? customProteomes.map((tag, idx) => <option key={`${tag}-${idx}`} value={tag}>{tag}</option>) : null
                            }
                        </HTMLSelect>
                        <InputGroup disabled={!can_insert} placeholder="Protein tag" value={protein.tag}
                            onValueChange={(value) => { setLastResult(null); setProtein(prev => { return { ...prev, tag: value } }) }} />
                        <InputGroup disabled={!can_insert} placeholder="Gene name" value={protein.gene_name}
                            onValueChange={(value) => setProtein(prev => { return { ...prev, gene_name: value } })} />
                        <InputGroup disabled={!can_insert} placeholder="Protein name" value={protein.protein_name}
                            onValueChange={(value) => setProtein(prev => { return { ...prev, protein_name: value } })} />
                        <TextArea disabled={!can_insert} placeholder="Sequence (optional)" value={protein.sequence}
                            onChange={(e) => setProtein(prev => { return { ...prev, sequence: e.target.value } })} rows={4} />
                        {
                            proteinExists ?
                                <Callout intent="warning" icon="warning-sign">
                                    {`A protein with the tag "${debouncedTag}" already exists${_.isString(existingProtein.proteome_tag) ? ` (proteome: ${existingProtein.proteome_tag})` : ""}. Submitting will update the existing protein entry.`}
                                </Callout>
                                : null
                        }
                        <Button disabled={!can_insert} icon={proteinExists ? "refresh" : "plus"} text={isCheckingTag ? "Checking tag..." : (proteinExists ? "Update protein" : "Add protein")} onClick={handleCustomProteinSubmit} intent={proteinExists ? "warning" : "primary"} />
                    </div>
                    :
                    <Callout intent="warning" icon="lock">
                        Only curators and admins can add custom protein entries.
                    </Callout>
            }
            {isLoading ? <p>{proteinExists ? "Updating protein..." : "Adding protein..."}</p> :
                isError ? <APIError error={error} /> :
                    isSuccess ? <Callout intent="success">{`The protein ${lastResult?.tag} was ${lastResult?.updated ? "updated" : "added"}.`}</Callout> : null}
        </div>
    )
}
