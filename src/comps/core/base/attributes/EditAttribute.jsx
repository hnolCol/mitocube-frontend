import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MultipleAttributeSelection } from "./MultipleAttributeSelection";
import { addStringToArrayOrRemove } from "@/services/arrays/transforms";
import { AttributesInput } from "../../input/api/DatasetAttributeInput";
import _ from "lodash"
import { Trait } from "../traits/Trait";
import { AttributeGroupSelection } from "@/comps/admin/attributes/Groups";
import { api } from "@/api";


import { APIAxiosError } from "../states/APIError";
import { HIGHLIGHT_COLOR } from "@mitocube/viz/src/colors/palette";
import { Alert, Callout, DialogBody } from "@blueprintjs/core";
import { getAttributeGroupWarnings } from "@/services/attributes";
import { StateSelection } from "@/comps/submission/filter/StateSelection";
import { StateMenuItem, StateSelectionMenu } from "../states/StateSelectionMenu";
import { StaticStateIndicator } from "../states/SubmssionState";

const REQUIRED_COLUMNS = [
    { key: "text", label: "Text" },
    { key: "description", label: "Description" },
    { key: "priority", label: "Priority" },
];
const INITIAL_ATTRIBUTE_STATE = {
    text : "",
    abbr: "",
    min_state : 0,
    priority : 500,
    allow_input : false,
    placeholder: "",
    children: [],
    parents : [],
    required_trait_tags: [],
    group_tags: ["dataset", "filter", "sample"],
    traits : []
}


export function EditAttribute({attribute_tag}) {

    const [attribute, setAttribute] = useState(INITIAL_ATTRIBUTE_STATE);
    const queryClient = useQueryClient();
    const [isErrorSuccessAlert, setIsErrorSuccessAlert] = useState(false)
    const {data : attributeProps, isSuccess : isAttributePropsSuccess} = api.attributes.queryAttributes.useGetAttribute({tag : attribute_tag}, {enabled : _.isString(attribute_tag) && attribute_tag.length > 0, staleTime : Infinity})
    const { data: children_tags, isSuccess: isChildrenSuccess } = api.attributes.queryAttributes.useGetAttributeChildren({tag : attribute_tag},{ enabled : _.isString(attribute_tag) && attribute_tag.length > 0, staleTime : Infinity})
    const { data: parent_tags, isSuccess: isParentsSuccess } = api.attributes.queryAttributes.useGetAttributeParents({tag : attribute_tag},{ enabled : _.isString(attribute_tag) && attribute_tag.length > 0, staleTime : Infinity})
    const {data : group_tags, isSuccess : isGroupTagsSuccess} = api.attributes.queryAttributes.useGetAttributeGroupsByAttribute({tag : attribute_tag}, {enabled : _.isString(attribute_tag) && attribute_tag.length > 0, staleTime : Infinity})
    const {data : min_state, isSuccess : isMinStateSuccess} = api.attributes.queryAttributes.useGetAttributeMinState({tag : attribute_tag}, {enabled : _.isString(attribute_tag) && attribute_tag.length > 0, staleTime : Infinity})
    const { data : ancestor_tags } = api.attributes.queryAttributes.useGetAttributeAncestors({tag : attribute_tag}, {enabled : _.isString(attribute_tag) && attribute_tag.length > 0, staleTime : Infinity})
    const {data : required_trait_tags, isSuccess : isRequiredTraitTagsSuccess } = api.traits.queryTraits.useGetRequiredTraits({tag : attribute_tag}, { enabled : _.isString(attribute_tag) && attribute_tag.length > 0, staleTime : Infinity})
    const {data : required_trait_owners} = api.traits.queryTraits.useGetRequiredTraitOwners({tag : attribute_tag}, {enabled : _.isString(attribute_tag) && attribute_tag.length > 0, staleTime : Infinity})

    const valid_required_trait_owner_tags = (parents) => new Set(_.union(parents, ancestor_tags))

    const pruneRequiredTraitsForParents = (required_traits, parents) => {
        if (!_.isArray(required_traits) || required_traits.length === 0) return []
        const valid_owners = valid_required_trait_owner_tags(parents)
        return required_traits.filter(trait_tag => {
            const owners = required_trait_owners?.[trait_tag]
            if (!_.isArray(owners)) return true
            return parents.length > 0 && _.intersection(owners, [...valid_owners]).length > 0
        })
    }

    
    useEffect(() => {
        //loading children and parents. 
        if (isChildrenSuccess && isParentsSuccess && isGroupTagsSuccess && isAttributePropsSuccess && isRequiredTraitTagsSuccess) {
            setAttribute(prevValues => { return { ...prevValues, children: children_tags, parents: parent_tags, group_tags, min_state, required_trait_tags, ...attributeProps } })
        }
    }, [isChildrenSuccess, isParentsSuccess, isGroupTagsSuccess, isAttributePropsSuccess, isMinStateSuccess, isRequiredTraitTagsSuccess, children_tags, parent_tags, group_tags, min_state, attributeProps, required_trait_tags])

    const { mutate : patchAttribute, isSuccess, isPending, isError, error } = api.attributes.modifyAttributes.useUpdateAttribute()

    const handleTraitSelection = (path) => {
        const trait_tag = _.last(path).tag
        setAttribute(prevValues => { return { ...prevValues, required_trait_tags: addStringToArrayOrRemove({ array: prevValues.required_trait_tags, string: trait_tag }) } })

    }
    
    const handleAttributeSubmit = () => {
        patchAttribute({tag : attribute_tag, ...attribute}, {
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: ["getAttribute", attribute_tag] })
                queryClient.invalidateQueries({ queryKey: ["getAttributeChildren"] })
                queryClient.invalidateQueries({ queryKey: ["getAttributeParents"] })
                queryClient.invalidateQueries({ queryKey: ["getAttributeAncestors"] })
                queryClient.invalidateQueries({ queryKey: ["getRequiredTraits", attribute_tag] })
                queryClient.invalidateQueries({ queryKey: ["getRequiredTraitOwners", attribute_tag] })
                setIsErrorSuccessAlert(true)
            },
            onError: () => {
                setIsErrorSuccessAlert(true)
            }
        })
    }

    const checkValid = () => {
        let valid = true
        let missingFields = [] 
        if (!(_.isString(attribute.text) && attribute.text.length > 0)) {
            valid = false
            missingFields.push("Provide text for the attribute.")
        }
        if (attribute.group_tags.length === 0) {
            valid = false
            missingFields.push("Select at least one attribute group.")
        }
        if (attribute.allow_input && (!_.isString(attribute.abbr) || attribute.abbr.length === 0)) {
            valid = false
            missingFields.push("Provide an abbreviation for the attribute if allow input is selected")
        }
        if (attribute.children.length > 0 && attribute.allow_input) {
            valid = false
            missingFields.push("Cannot allow input if the attribute has children.")
        }
        if (!attribute.allow_input && _.isString(attribute.placeholder) && attribute.placeholder.length > 0) {
            valid = false
            missingFields.push("A placeholder can only be defined if allow input is selected.")
        }
        
        return { valid, missingFields }
    }


    const { valid, missingFields } = checkValid()
    return <div className="flex flex-column div--expand gap--default">
        <Alert style={{overflowX : "scroll"}} isOpen={isErrorSuccessAlert} onClose={() => { setIsErrorSuccessAlert(false) }} confirmButtonText="Close" intent="danger">
            <DialogBody>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {isError ? <APIAxiosError error={error} /> : null}
                {isSuccess ? <div style={{color : HIGHLIGHT_COLOR}}><h3>Attribute update successful!</h3></div> : null}
                </div>
            </DialogBody>
        </Alert>
        <Alert isOpen={isPending} onClose={() => {}} confirmButtonText="Close" intent="primary">
            <div>Inserting attribute...</div>
        </Alert>
        <h3>Edit Attribute</h3>

        <input className="text-input" type="text" placeholder="Attribute text" value={attribute.text} onChange={(e) => setAttribute(prevValues => { return { ...prevValues, text: e.target.value } })} />
        <input className="text-input" type="number" placeholder="Priority" value={_.toString(attribute.priority)} onChange={(e) => setAttribute(prevValues => { return { ...prevValues, priority: parseInt(e.target.value) } })} />
        
        <h3>Settings</h3>
        <div className="margin-left--medium">
            <h4>Minimal State</h4>
            <span>Define the minimum state that is required for the attribute to be shown. For example, attributes that are only relevant for the processing of the sample (protease) or Measuring (instrument). Attributes describing the samples should be defined as submitted</span>
            <div className="flex center-items" style={{ gap: "0.2rem", marginTop: "0.5rem" }}>
                <StaticStateIndicator state_tag={attribute.min_state}/>
                <StateSelectionMenu onSelection={(state) => setAttribute(prevValues => { return { ...prevValues, min_state: state } })} current_state_tag={attribute.min_state} />
            </div>
            <h4>Attribute Groups</h4>
            <span>Select attribute groups. Select sample attribute if the attribute should be available for sample condition definition. </span>
            <div className="margin--little"><AttributeGroupSelection
                allowAdd
                onSelection={group_tag => setAttribute(prevValues => { return { ...prevValues, group_tags: addStringToArrayOrRemove({ array: prevValues.group_tags, string: group_tag }) } })}
                selected_tags={attribute.group_tags} /></div>
            {getAttributeGroupWarnings({ group_tags: attribute.group_tags }).map(warning =>
                <Callout key={warning} className="margin-bottom--medium" intent="warning">{warning}</Callout>
            )}
        <h4>Value Input</h4>
            <div>    
            <span>Allowing users to enter a value. For example for a concentration, id, duration etc. If set to true a values must always be entered. In addition, a trait must also be defined (examples:  °C, min, h, mM, etc).</span>
        </div>
        <div className="flex flex-column">
        <div style={{ width: "100%", marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
                    <input type="checkbox" id="allow_input" checked={attribute.allow_input} onChange={(e) => setAttribute(prevValues => { return { ...prevValues, allow_input: e.target.checked, placeholder: e.target.checked ? prevValues.placeholder : "" } })} />
                    <label htmlFor="allow_input" style={{ fontSize: 14, color: "#111827", fontWeight: 600, cursor: "pointer" }}>
                        Allow input
                    </label>
        </div>
        
                {
                    attribute.allow_input && <div>
                    <h4>Abbreviation</h4>
                    <input className="text-input" type="text" placeholder="Abbreviation" value={attribute.abbr} disabled={!attribute.allow_input} onChange={(e) => setAttribute(prevValues => { return { ...prevValues, abbr: e.target.value } })} />
                    <div className="font-size--smallest">Abbreviation is used in condition application view to display a value. Only relevant if allow_input is <code>true</code></div>
                    <h4>Placeholder</h4>
                    <input className="text-input" type="text" placeholder="Placeholder example (e.g. 2)" value={attribute.placeholder} onChange={(e) => setAttribute(prevValues => { return { ...prevValues, placeholder: e.target.value } })} />
                    <div className="font-size--smallest">Example value displayed inside the input field, e.g. "2" for a concentration. Only relevant if allow_input is <code>true</code>.</div>
                </div>}
        </div>
            <h4>Hierarchy</h4>
            <div className="flex flex-column" style={{borderLeft : "0.5px solid black", paddingLeft : "1rem", marginLeft : "1rem", gap : "0.5rem"}}>
                
                <div>
                <h4>Attribute parents</h4>
                    <span>Defines parents of the specific attribute. For example, defining a specific heart region then, att_organ:heart should be the parent. This leads to a hierarchical entry of the attributes.
                        Note that required traits must be of the same attribute as its parent.</span>
                
                 <MultipleAttributeSelection selectedItems={attribute.parents}
                    onAttributeSelect={(selected_attribute_tag) => setAttribute(prevValues =>
                    {
                        const parents = addStringToArrayOrRemove({ array: prevValues.parents, string: selected_attribute_tag })
                        return { ...prevValues, parents,
                            required_trait_tags: prevValues.parents.includes(selected_attribute_tag) ? pruneRequiredTraitsForParents(prevValues.required_trait_tags, parents) : prevValues.required_trait_tags }
                    })} />
                </div>
                <div>
                    <h4>Required traits</h4>
                <div>
                    Required traits are used to define the conditions under which this attribute is applicable. For example, if a trait is required, the attribute will only be applicable if the trait is present in the condition. Required traits can belong to the attribute's parents or to any attribute further up the hierarchy, so that a higher-level selection can gate the display of nested attributes.
                </div>
                    <AttributesInput placeHolderText="Select required traits for the attribute"
                        handleTraitSelection={handleTraitSelection}
                        ignoreParents={true}
                        selected_traits={attribute.required_trait_tags}
                        matchTargetWidth={true}
                        attribute_tags={_.union(attribute.parents, ancestor_tags)}
                        disabled={attribute.parents.length === 0 && (!_.isArray(ancestor_tags) || ancestor_tags.length === 0)} />
                
                <div className="flex">{attribute.required_trait_tags.map(trait_tag => <Trait key={trait_tag} trait_tag={trait_tag} />)}</div>
                </div>

                <div>
                <h4>Attribute children</h4>
                <div>Defines children of the specific attribute. For example, if you want to be able to define a duration or a concentration to the attribute, select them here.</div>
            
                <MultipleAttributeSelection selectedItems={attribute.children}
                    onAttributeSelect={(attribute_tag) => setAttribute(prevValues =>
                    { return { ...prevValues, children: addStringToArrayOrRemove({ array: prevValues.children, string: attribute_tag }) } })} />
                </div>
                </div>
        </div>
        

       
        <button className="dialog-button" style={{backgroundColor : valid && !isPending ? HIGHLIGHT_COLOR :"lightgrey", color : valid && !isPending ? "white" : "darkgrey"}} onClick={handleAttributeSubmit} disabled={!valid || isPending}>Update</button>
        <div className="font-size--smallest flex flex-column" style={{color: "#862323"}}>{missingFields.map(field => <div key={field}>{field}</div>)}</div>

    </div>
}