import _, { has } from "lodash"
import "./style.css"
import { useEffect, useState } from "react"

import PropTypes from 'prop-types'

import { api } from "@/api";
import { TraitInput } from '../../input/api/TraitInput'
import { MinimalTextInput } from '../../input/MinimalTextInput'
import { FeatureInput } from '../../input/api/FeatureInput'
import { Trait } from '../traits/Trait'
import { RemoveButton } from "../buttons/RemoveButton";
import { motion } from "framer-motion"


const AMINO_ACID_ATTRIBUTES = new Set(["att_aa_substitution"])
const DNA_ATTRIBUTES = new Set(["att_grna", "att_crispr_hdr", "att_sirna_sequence"])


export function AttributeTraitInput({ has_selection, selection, childTrait, attribute, attributeHasTraits, getInput, handleSingleTraitSelection, handleTraitValueInput, referenceID, highlight = false, }) {
    return (
    <div style={highlight ? { color: "#fff" } : undefined}>
        <MinimalTextInput
                value={getInput()}
                placeholder={attributeHasTraits && !has_selection ? `Select ${attribute.text} first ->` : (`${attribute.text} e.g. (${attribute.placeholder})` || attribute.text)}
                disabled={!has_selection}
                callbackKey={attribute.tag}
                allowAminoAcidsOnly={AMINO_ACID_ATTRIBUTES.has(attribute.tag)}
                allowDNAOnly={DNA_ATTRIBUTES.has(attribute.tag)}
                onChange={(value) => handleTraitValueInput(value)}
                suffix_trait_tag={childTrait}
                style={highlight ? { color: "#fff" } : {}}
                highlight={highlight} />
                           
        {attributeHasTraits ?
            
            <TraitInput
                attribute_tag={attribute.tag}
                highlight={highlight}
                onItemSelect={(attribute_tag, trait_tag) => handleSingleTraitSelection(trait_tag, referenceID)} //was false true 
                selected_trait={has_selection && _.isString(childTrait) ? childTrait : undefined}
                onTraitLoadSuccess={(d) => _.isArray(d) && d.length > 0 && !has_selection ? handleSingleTraitSelection(d[0], referenceID) : null}
            /> : null}
    </div>
    )
}



TraitChildren.propTypes = {
    children_tags: PropTypes.array,
    onChildrenSelection: PropTypes.func,
    getSelectionByPath: PropTypes.func,
    path: PropTypes.array,
    selectedRows: PropTypes.array,
    rowIndex: PropTypes.number,
    index: PropTypes.number,
    onRemove: PropTypes.func,
    referenceID: PropTypes.string,
    displayChildrenUponSelection: PropTypes.bool,
    selected_proteome_tags: PropTypes.arrayOf(PropTypes.string)
}
/**
 * @description Container for displaying children of a attribute. 
 * @param {Object} props 
 * @param {String[]} props.children_tags The tags of the children.  
 * @returns 
 */
export function TraitChildren({ children_tags, onChildrenSelection, getSelectionByPath, path, selectedRows, rowIndex, index = 0, onRemove, referenceID, displayChildrenUponSelection = true, selected_proteome_tags = [], highlight = false}) {
    const useGrid = _.isArray(children_tags) && children_tags.length > 1
    return (<div style={highlight ? { color: "#fff" } : undefined}>
        {
            _.isArray(children_tags) && children_tags.length ?
                <div style={useGrid ? { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: "0.5rem" } : undefined}>
                {children_tags.map(tag => <TraitChildSelection
                    key={tag}
                    attribute_tag={tag}
                    onSelection={onChildrenSelection}
                    {...{
                        path,
                        rowIndex,
                        selectedRows,
                        index,
                        getSelectionByPath,
                        onRemove,
                        referenceID,
                        displayChildrenUponSelection,
                        selected_proteome_tags,
                        highlight
                    }} />)}
                    </div>
                : null}
    </div>)
}



/**
 * @description Displays a child trait selection input for a given attribute tag.
 * @param {Object} props 
 * @param {String} props.attribute_tag The tag of the attribute for which the children should be displayed.
 * @param {Function} props.onSelection Callback function to handle the selection of a child trait.
 * @param {String[]} props.selectedRows The currently selected rows.
 * @param {String[]} props.path The path to the current attribute and trait.
 * @param {Function} props.getSelectionByPath Function to get the selection by path.
 * @param {Number} props.rowIndex The index of the row in the table.
 * @param {Number} props.index The index of the current attribute in the hierarchy. 
 * @param {String} props.referenceID The reference ID for the current selection.
 * @returns 
 */
export function TraitChildSelection({ attribute_tag, onSelection, path, selectedRows, index, getSelectionByPath, rowIndex, onRemove, referenceID, displayChildrenUponSelection, selected_proteome_tags = [], highlight = false }) {
    

    const [requiredTraitsValid, setRequiredTraitsValid] = useState()
    const { data: attribute, isSuccess } = api.attributes.queryAttributes.useGetAttribute({ tag: attribute_tag }, {enabled : _.isString(attribute_tag), staleTime : Infinity})
    const { data: required_traits, isSuccess : requiredTraitsChecked, isLoading : isLoadingRequirements } = api.traits.queryTraits.useGetRequiredTraits({ tag: attribute_tag }, { enabled: _.isString(attribute_tag) && isSuccess, staleTime : Infinity })
    // owner attribute tags of each required trait, resolved backend-side via HAS_TRAIT from the unique trait tag
    const hasRequiredTraits = requiredTraitsChecked && _.isArray(required_traits) && required_traits.length > 0
    const { data: requiredTraitOwners, isSuccess: requiredTraitOwnersChecked, isError: requiredTraitOwnersError } = api.traits.queryTraits.useGetRequiredTraitOwners({ tag: attribute_tag }, { enabled: _.isString(attribute_tag) && isSuccess && hasRequiredTraits, staleTime : Infinity })
    const {data : children, isSuccess : childrenIsSuccess} = api.attributes.queryAttributes.useGetAttributeChildren({tag : attribute_tag}, {enabled : _.isString(attribute_tag) && isSuccess, staleTime : Infinity})
    const {data : traitCount, isSuccess : isSuccessTraitCount} = api.traits.queryTraits.useGetTraitCount({tag : attribute_tag}, {enabled : _.isString(attribute_tag) && isSuccess, staleTime : Infinity})
    const default_proteome = selected_proteome_tags.length > 0 ? selected_proteome_tags.length > 1 ? selected_proteome_tags.filter(t => t !== "ctrl")[0] : selected_proteome_tags[0] : undefined
    const attributeHasTraits = isSuccessTraitCount && traitCount > 0
    let track_path = _.concat(path, [{ "tag": attribute_tag, "type": "attribute", "id": referenceID }])
    const selection = _.isFunction(getSelectionByPath) ? getSelectionByPath(track_path, rowIndex) : undefined 
   
    const allow_multiple_selection  = true 
    const has_selection = _.isArray(selection) && selection.length > 0 && _.isString(selection[0].tag)
    const childTrait = has_selection && _.isString(selection[0].tag) ? selection[0].tag : undefined

    // console.log(required_traits)
    // console.log(requiredTraitOwners)

    const handleTraitSelection = (trait_tag, referenceID, enforceSingleVariantPerGroup = false, replaceChildrenAtLeaf = false) => {
    
        if (has_selection && allow_multiple_selection === false) {
            //check if multiple allowed??
            const p_remove = _.concat(track_path, [{ "type": "trait", "tag": selection[0].tag, "id": referenceID }])
            if (_.isFunction(onRemove)) onRemove(p_remove, [rowIndex], referenceID)
        }
        else if (has_selection && allow_multiple_selection === true && selection.map(s => s.tag).includes(trait_tag)) {
            const p_remove = _.concat(track_path, [{ "type": "trait", "tag": trait_tag, "id": referenceID }])
            if (_.isFunction(onRemove)) onRemove(p_remove, [rowIndex], referenceID)
            return
        }
        
        const p = _.concat(track_path, [{ "type": "trait", "tag": trait_tag, "id": referenceID }])
        onSelection(p, [rowIndex], enforceSingleVariantPerGroup, replaceChildrenAtLeaf)
    }

    const handleTraitValueInput = (value, enforceSingleVariantPerGroup = false, replaceChildrenAtLeaf = false) => {
        const p = _.concat(track_path, [{ "type": "trait", "value": value, "tag": selection[0].tag, "id": referenceID }])
        onSelection(p, [rowIndex], enforceSingleVariantPerGroup, replaceChildrenAtLeaf) //adding the value should not have an effect on the single child level or type, as the value is not relevant for the children display.
    }

    // handles selection of single trait! For example a unit 
    const handleSingleTraitSelection = (trait_tag, referenceID) => {
        const p = _.concat(track_path, [{ "type": "trait", "tag": trait_tag, "id": referenceID }]) 
        onSelection(p, [rowIndex], false, false, true)
    }

    const handleFeatureSelection = (tag) => {
        const currentProteins = getFeatureInput()
        const updatedProteins = currentProteins.includes(tag)
            ? currentProteins.filter(p => p !== tag)
            : [...currentProteins, tag]
        const combinedValue = updatedProteins.join("||")

        onSelection(
            _.concat(track_path, [{ "type": "trait", "value": combinedValue, "tag": selection[0].tag, "id": referenceID }]),
            [rowIndex],
            allow_multiple_selection
        )
    }
    /**
     * @description Get the input value for the text input. The given path is screened to match and the value is returned.
     * @returns {String} The input value for the text input.
     */
    const getInput = () => {
        const input = getSelectionByPath(track_path, rowIndex)
        if (_.isArray(input) && input.length > 0) {

            const value = input.map(i => i.value)[0]
            return _.isString(value) ? value : ""
        }
        return ""
    }

    const handleRemove = (path) => {
        if (_.isFunction(onRemove)) onRemove(path, [rowIndex], referenceID)
    }

    useEffect(() => {
        if (requiredTraitsChecked && _.isArray(required_traits) && required_traits.length === 0) {
            setRequiredTraitsValid(true)
            return
        }
        if (!(requiredTraitsChecked && _.isArray(required_traits) && path.length > 0)) {
            setRequiredTraitsValid(false)
            return
        }
        // wait until the owner alignment is loaded (fall back to legacy behavior if the endpoint errors)
        if (hasRequiredTraits && !requiredTraitOwnersChecked && !requiredTraitOwnersError) return
        const ownersMap = requiredTraitOwnersError ? undefined : requiredTraitOwners
        const pathTags = path.map(p => p.tag)
        const pathAttributeTags = path.filter(p => p.type === "attribute").map(p => p.tag)
        // only check required traits whose owning attribute is part of the current parent
        // hierarchy; entries owned by other attributes are ignored here, so that an attribute
        // (e.g. concentration) can be a dependency of multiple parent attributes while each
        // parent branch still enforces its own specific traits
        const applicableRequiredTraits = required_traits.filter(required_tag => {
            const ownerTags = ownersMap?.[required_tag]
            if (!_.isArray(ownerTags)) return true // no owner info (legacy endpoint or plain tag): keep entry applicable, legacy check below
            return ownerTags.some(ownerTag => (pathAttributeTags.length > 0 ? pathAttributeTags : pathTags).includes(ownerTag))
        })
        // console.log("Applicable Required Traits:", applicableRequiredTraits, pathTags)
        // console.log(_.intersection(applicableRequiredTraits, pathTags).length, "LENGHT LONGER?")
        if (applicableRequiredTraits.length === 0) {
            setRequiredTraitsValid(true) // no required trait applies to this parent branch
        } else {
            // group the applicable required traits by their owning attribute within the
            // hierarchy: a single selected trait satisfies its owning attribute (OR within
            // one attribute), while every owning attribute in the hierarchy must be
            // satisfied (AND across attributes). Traits without owner info fall back to the
            // legacy behavior of requiring every such trait to be selected.
            const hierarchyTags = pathAttributeTags.length > 0 ? pathAttributeTags : pathTags
            const traitsByOwner = _.groupBy(applicableRequiredTraits, required_id => {
                const ownerTags = ownersMap?.[required_id]
                return _.isArray(ownerTags) ? ownerTags.find(ownerTag => hierarchyTags.includes(ownerTag)) : "unknown"
            })
            const unknownTraits = traitsByOwner["unknown"] ?? []
            const unknownTraitsSatisfied = _.intersection(unknownTraits, pathTags).length === unknownTraits.length
            const ownersSatisfied = _.keys(traitsByOwner)
                .filter(owner => owner !== "unknown")
                .every(owner => _.intersection(traitsByOwner[owner], pathTags).length > 0)
            setRequiredTraitsValid(unknownTraitsSatisfied && ownersSatisfied)
        }
    }, [path.map(p => p.tag).join("-"), _.isArray(required_traits) ? required_traits.join("-") : "", requiredTraitsChecked, requiredTraitOwnersChecked, requiredTraitOwnersError, JSON.stringify(requiredTraitOwners ?? null)])

    const getFeatureInput = () => {
        const input = getSelectionByPath(track_path, rowIndex)
        if (_.isArray(input) && input.length > 0) {
            const value = _.head(input).value
            if (!_.isString(value) || value.length === 0) return []
            return value.split("||").filter(Boolean)
        }
        return []
    }

    if (isLoadingRequirements) return null
    if (!requiredTraitsValid) return null
    if (requiredTraitsChecked && required_traits.length > 0 && requiredTraitsValid === false) return null

    // in the two-column TraitChildren grid, compact input fields share a row while
    // complex children (feature inputs, trait selections with nested children) span the full width
    const spanFullWidth = !attribute.allow_input || attribute_tag === "att_protein"

    return <div style={{ ...(highlight ? { color: "#fff" } : null), ...(spanFullWidth ? { gridColumn: "1 / -1" } : null) }}> {
        isSuccess ?
            <div style={{marginLeft : `${index * 2}px`}}>
                {attribute.allow_input ?
                    <div className='flex flex-column'>
                        <div className='flex center-items'>

                            {attribute_tag === "att_protein" ?
                                <div>
                                    <div className="flex center-items">
                                        <FeatureInput
                                            showFavorite={false}
                                            proteome_tags={[has_selection ? selection.map(s => s.tag) : [], ...selected_proteome_tags].flat()}
                                            onItemSelect={(a, tag) => handleFeatureSelection(tag)}
                                            onItemRemove={(a, tag) => handleFeatureSelection(tag)}
                                            selectedItems={getFeatureInput()}
                                        />
                                        <TraitInput
                                            attribute_tag={"att_proteome"}
                                            highlight={highlight}
                                            onItemSelect={(attribute_tag, trait_tag) => handleTraitSelection(trait_tag, referenceID, true)}
                                            selected_trait={selection && has_selection ? selection.map(s => s.tag) : undefined}
                                            onTraitLoadSuccess={(d) => _.isArray(d) && d.length > 0 && !has_selection ? selected_proteome_tags.length > 0 ? handleTraitSelection(default_proteome, referenceID, true) : handleTraitSelection(d[0], referenceID, true) : null}
                                        />
                                    </div>
                                    {_.isArray(selection) && selection.length === 0 && !has_selection ? <div className='font-size--smallest'>No proteome available. Please select a proteome.</div> : null}
                                    {has_selection ? <div className='font-size--smallest'><strong>Proteome: </strong>{_.join(selection.map(s => s.tag), ", ")}</div> : null}
                                
                                </div> :
                        
                                <MinimalTextInput
                                    value={getInput()}
                                    placeholder={attributeHasTraits && !has_selection ? `Select ${attribute.text} first ->` : (_.isString(attribute.placeholder) ? `${attribute.text} (${attribute.placeholder})` : attribute.text)}
                                    disabled={!has_selection}
                                    callbackKey={attribute_tag}
                                    allowAminoAcidsOnly={AMINO_ACID_ATTRIBUTES.has(attribute.tag)}
                                    allowDNAOnly={DNA_ATTRIBUTES.has(attribute.tag)}
                                    onChange={(value) => handleTraitValueInput(value)}
                                    suffix_trait_tag={childTrait}
                                    style={highlight ? { color: "#fff" } : {}}
                                    highlight={highlight} />}
                           
                            {attributeHasTraits ?
                                
                                <TraitInput
                                    attribute_tag={attribute_tag}
                                    highlight={highlight}
                                    onItemSelect={(attribute_tag, trait_tag) => handleSingleTraitSelection(trait_tag, referenceID)} //was false true 
                                    selected_trait={has_selection ? selection[0].tag : undefined}
                                    onTraitLoadSuccess={(d) => _.isArray(d) && d.length > 0 && !has_selection ? handleSingleTraitSelection(d[0], referenceID) : null}
                                /> : null}
                        </div>
                    </div> :

            
                        
                        <motion.div  style={{marginTop : "0.1rem", paddingTop : "0.1rem", width : "100%", backgroundColor : "transparent", color : highlight ? "#fff" : undefined, borderRadius : "0.2rem", marginBottom : "0.25rem", paddingLeft : "0.1rem", paddingRight : "0.25rem"}}>
                            <TraitInput
                                attribute_tag={attribute_tag}
                                highlight={highlight}
                                text={attribute.text}
                                selected_trait={has_selection ? selection.map(s => s.tag) : undefined}
                                onItemSelect={(attribute_tag, trait_tag) => handleTraitSelection(trait_tag, referenceID, false, false)} />
                        
                            <div className="div--expand">
                                {selection && _.isArray(selection) && selection.length > 0 ? selection.map(s => <div className="flex flex-column " key={s.tag + '-' + referenceID + s.type + s.value + attribute_tag + rowIndex}>
                                    <div className="flex justify-space-between" style={{width : "100%"}}>
                                        <Trait trait_tag={s.tag} /> 
                                        <RemoveButton fontColor={highlight ? "#fff" : undefined} onRemove={() => handleRemove(_.concat(track_path, [{ type: "trait", tag: s.tag, id: referenceID }]))} /> 
                                    </div>
                                    <div className="margin-left--little" style={{borderLeft : "1px solid #ccc"}}>
                                        <TraitChildren
                                            key={`children-${s.tag}-${referenceID}-${s.type}-${s.value}-${attribute_tag}-${rowIndex}`}
                                            children_tags={children}
                                            {...{
                                                path: _.concat(track_path, [{ type: "trait", tag: s.tag, id: referenceID }]),
                                                rowIndex,
                                                getSelectionByPath,
                                                selectedRows,
                                                onChildrenSelection: onSelection,
                                                index: index + 1,
                                                referenceID: referenceID,
                                                onRemove,
                                                highlight
                                            }} /> 
                                    </div>
                                        
                                    </div> )  : null}
                            </div>
                    </motion.div> 
                    }



                {!allow_multiple_selection && childrenIsSuccess && (!displayChildrenUponSelection || has_selection) && children.length > 0 ?
                    <TraitChildren
                        children_tags={children}
                        {...{
                            path: _.concat(track_path,[{type : "trait", tag: childTrait, id : referenceID}]),
                            rowIndex,
                            getSelectionByPath,
                            selectedRows,
                            onChildrenSelection: onSelection,
                            index: index + 1,
                            referenceID: referenceID,
                            highlight
                        }} /> : null}
                </div > : null
            }
            </div>
}
