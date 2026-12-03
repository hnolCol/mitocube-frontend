
import _ from "lodash"
import { addStringToArrayOrRemove } from "../../../../../services/arrays/transforms"
import SamplesAttributes from "./SampleAttributes"
import { useState } from "react"
import { Alert } from "@blueprintjs/core"
import { constructSampleNames } from "../../../../../services/samples"


const sameNode = (a, b, ignore_id = false) => {
    return a.type === b.type &&
           a.tag === b.tag &&
           (ignore_id || a.id === b.id);
}


export function deleteByPath(data, path, ignore_id = false) {
    if (path.length === 0) return false; // Nothing to delete
  
    const [current, ...restPath] = path;
  
    // Find the index of the node at this level
    const idx = data.findIndex(
      n => sameNode(n, current, ignore_id)
    );
    if (idx === -1) return false; // Node not found
    
    if (restPath.length === 0) {
      // This is the node to delete
      data.splice(idx, 1);
      return true;
    } else {
      // Recurse into children
      if (data[idx].children) {
        return deleteByPath(data[idx].children, restPath, ignore_id);
      } else {
        return false; // Path does not exist
      }
    }
}
  
export const findNode = (data, type, tag, id) => {
    if (!_.isArray(data) || data.length === 0) return undefined;

    for (const node of data) {
        if (!node) continue;
        if (sameNode(node, { type, tag, id })) {
            return node; // found, stop searching
        }
        if (_.isArray(node.children) && node.children.length > 0) {
            const found = findNode(node.children, type, tag, id);
            if (found) return found;
        }
    }

    return undefined;
}

export const findAndInsertTree = (
    data,
    path,
    options = {},
    ) => {
        const {singleTrait = false} = options;
    
        // Stop if nothing to process
        if (!path || path.length === 0) return;
        const [current, ...restPath] = path;

        // Validate required fields
        if (
            current.tag === undefined ||
            current.id === undefined ||
            current.type === undefined
        ) {
            return;
        }

        // Try to find existing node
        let node = data.find(n => sameNode(n, current)
        )
        // Create node if it doesn't exist
        if (!node) {
            node = {
                ...current,
                children: [],
            };

            data.push(node);
        }
        
        if (singleTrait && restPath.length === 0) {
            data.length = 0;
            data.push(node);
        }

        // Update value if changed
        if (
            Object.prototype.hasOwnProperty.call(current, "value") &&
            current.value !== node.value && sameNode(node, current, true)
        ) {
            node.value = current.value;
        }

        // Ensure children exists
        if (!node.children) {
            node.children = [];
        }

        // Recurse
        findAndInsertTree(
            node.children,
            restPath,
            options
        );
};


export const checkPathExists = (data, path, ignore_id = false) => {
    if (!_.isArray(data) || data.length === 0) return false; // No data to search
    if (path.length === 0) return false; // Nothing to find
    const [current, ...restPath] = path;

    let node = data.find(
        n => sameNode(n, current, ignore_id) && n.value == current.value //keep == here so that null and undefined return true 
    );  
    // If not found, return false  
    if (!node) return false;
    if (restPath.length === 0) {    
        return true; // Found the node
    }
    // Recurse into children
    if (!node.children || node.children.length === 0) {
        return false;
    }
    return checkPathExists(node.children, restPath, ignore_id);
}


export const findPath = (data, path) => { 
    if (!_.isArray(data) || data.length === 0) return undefined; // No data to search
    if (path.length === 0) return undefined; // Nothing to find
    const [current, ...restPath] = path;

    // Find node by type and tag
    let node = data.find(n => sameNode(n, current));
    // If not found, return undefined
    if (!node) return undefined;
    if (restPath.length === 0) {
        return node;
    }
    // Recurse into children
    if (!node.children || node.children.length === 0) {
        return undefined;
    }
    return findPath(node.children, restPath);
}


export const findChildrenByPath = (data, path, ignore_id = false) => {
    const [current, ...restPath] = path;
    //if (!_.isObject(current)) return 
    // Find node by type and tag
    let node = data.find(n => sameNode(n, current, ignore_id)
    );

    // If not found, create and push it
    if (!node) return 

    if (restPath.length === 0) {
        return node.children
    } 

    return findChildrenByPath(node.children, restPath);
    }


export function addIDToPath(path, id) {
    return path.map(p => { return { ...p, id } })
}

/**
 * @description Collects the input fields available under the given attribute in a
 * sample row. A field is a trait whose attribute has "allow_input" semantics: for a
 * flat input attribute (e.g. "Mouse ID") the selected trait itself carries the value;
 * for nested hierarchies (e.g. technique -> esiRNA -> concentration/duration) each
 * child attribute's selected trait is a separate input field.
 * @param {Object[]} row - The attribute nodes of a single sample row.
 * @param {String} attribute_tag - The attribute to search under.
 * @returns {{path: Object[], attribute_tag: String, trait_tag: String}[]} Input fields.
 */
export const collectInputFields = (row, attribute_tag) => {
    const attributeNode = _.isArray(row) ? row.find(p => p.type === "attribute" && p.tag === attribute_tag) : undefined
    if (!attributeNode) return []

    const selectedTraits = _.isArray(attributeNode.children)
        ? attributeNode.children.filter(c => c.type === "trait")
        : []

    return _.flatten(selectedTraits.map(selectedTrait => {
        // nested: one input field per selected child attribute under the selected trait
        const childAttributes = _.isArray(selectedTrait.children)
            ? selectedTrait.children.filter(c => c.type === "attribute")
            : []
        if (childAttributes.length > 0) {
            return childAttributes
                .map(childAttribute => {
                    const childTrait = _.isArray(childAttribute.children) && childAttribute.children.length > 0
                        ? childAttribute.children.find(c => c.type === "trait")
                        : undefined
                    if (!childTrait) return undefined
                    return {
                        path: [
                            { type: "trait", tag: selectedTrait.tag },
                            { type: "attribute", tag: childAttribute.tag },
                            { type: "trait", tag: childTrait.tag }
                        ],
                        attribute_tag: childAttribute.tag,
                        trait_tag: childTrait.tag
                    }
                })
                .filter(Boolean)
        }

        // flat input attribute: the selected trait itself carries the value
        return [{
            path: [{ type: "trait", tag: selectedTrait.tag }],
            attribute_tag,
            trait_tag: selectedTrait.tag
        }]
    }))
}

/**
 * @description Resolves the pasted input field against a target row's own trait
 * selection so that pasting values does not copy the source row's traits into
 * the target row. Falls back to the source field path when the row has no
 * matching input field.
 * @param {Object[]} row - The attribute nodes of the target sample row.
 * @param {String} attribute_tag - The sample attribute (table column).
 * @param {Object} field - The source input field (from collectInputFields).
 * @returns {Object[]} The trait path of the input field within the target row.
 */
export const resolveRowInputField = (row, attribute_tag, field) => {
    const rowFields = collectInputFields(row, attribute_tag)
    if (rowFields.length === 0) return field.path
    return (rowFields.find(f => f.attribute_tag === field.attribute_tag && f.trait_tag === field.trait_tag)
        ?? rowFields.find(f => f.attribute_tag === field.attribute_tag)
        ?? rowFields[0]).path
}

export function addIDToHierarchy(data, id) {
    return data.map(item => {
        const newItem = { ...item, id };
        if (item.children && item.children.length > 0) {
            newItem.children = addIDToHierarchy(item.children, id);
        }
        return newItem;
    });
}

/**
 * @description Deep-merges a source trait subtree (with values and children) into the target
 * children array, matching nodes by type+tag. Existing nodes are kept and their value is
 * updated when the source carries one, so re-applying a "used" entry is idempotent.
 * @param {Object[]} targetChildren - The children array to merge into (mutated).
 * @param {Object} sourceNode - The source node ({type, tag, value?, children?}).
 */
export const mergeSubtreeInto = (targetChildren, sourceNode) => {
    if (!_.isArray(targetChildren) || !_.isObject(sourceNode) || !_.isString(sourceNode.tag)) return
    let node = targetChildren.find(n => n.type === sourceNode.type && n.tag === sourceNode.tag)
    if (!node) {
        node = _.cloneDeep(sourceNode)
        node.children = []
        targetChildren.push(node)
    }
    if (Object.prototype.hasOwnProperty.call(sourceNode, "value") && sourceNode.value !== node.value) {
        node.value = sourceNode.value
    }
    if (_.isArray(sourceNode.children) && sourceNode.children.length > 0) {
        if (!_.isArray(node.children)) node.children = []
        sourceNode.children.forEach(child => mergeSubtreeInto(node.children, child))
    }
}

/**
 * Wrapper for the sample attribute table component.
 * @param {Object} props 
 * @param {Object} props.submission - The submission object (e.g. coming from a useState) 
 * @param {Function} props.updateSubmission - The submission update function (e.g. coming from a useState) 
 * @param {Number} props.numberReplicates - The number of replicates for the submission
 * @returns 
*/
export function SampleAttributeTableWrapper({ submission, updateSubmission, numberReplicates, selected_proteome_tags}) {
    // wrapper to the sample attributes table
    const [alertProps, setAlertProps] = useState({ isOpen: false, children: <div></div> })

    const update = changes => 
        updateSubmission(prevValues => { return { ...prevValues, ...changes, rerenderTableDependency: Math.random() } })

    const addSampleAttr = () => {
        //adds a new sample attribute
        updateSubmission(prevValues => { return { ...prevValues, samplesAttributes: _.concat(prevValues.samplesAttributes, [[]]) } })
    }
    
    const clearAttributeTableByRowIndex = (rowIdces, attribute_tag) => {
        //clear rows in table for specific attribute by its tg
        let attributeTable = submission.attributeTable.slice()
        rowIdces
            .filter(rowIndex => rowIndex < submission.sampleNames.length)
            .forEach((rowIndex) => deleteByPath(attributeTable[rowIndex],[{ type: "attribute", tag: attribute_tag, id : submission.referenceIDs[rowIndex] }], false))
        update({ attributeTable });
        
    }

    const clearColumnByAttributeTag = (attribute_tag) => {
        // clears the complete column of the samples attributes
        let attributeTable = submission.attributeTable.slice()
        let path = [{ type: "attribute", tag: attribute_tag }]

        _.range(attributeTable.length).forEach(rowIndex => deleteByPath(attributeTable[rowIndex], path, true))        
        update({ attributeTable });
    }

    /**
     * 
     * @param {Number[]} rowIdcs The selected table rowIndex
     * @param {String} genotype_tag - The selected genotype tag to be added or removed from the selected rows
     */
    const handleGenotypeSelection = (rowIdces, genotype_tag) => {
        let genotype_tags = [...submission.genotypes]
        
        rowIdces
            .filter(rowIndex => rowIndex < submission.sampleNames.length)
            .forEach(rowIndex => {
                genotype_tags[rowIndex] = addStringToArrayOrRemove({array: genotype_tags[rowIndex], string : genotype_tag})
            })
        update({ genotypes: genotype_tags });
    }
    
    

    const clearGenotypeColumn = (rowIdcs) => {

        if (_.isArray(rowIdcs)) {

            let genotypes = submission.genotypes
            _.forEach(rowIdcs, rowIdx => {
                genotypes[rowIdx] = []
            })
            update({ genotypes });
        }
        else {
            //if not an array remove all
            update({ genotypes: [] });
        }
        
    }

    const repeatSelection = (rowIdcs, attribute_tag) => {
        const rowIdcsOrdered = rowIdcs.slice().sort((a, b) => a - b)

        let d = submission.attributeTable.slice()
        const n_samples = d.length
        const selection = rowIdcsOrdered.map(rowIdx => d[rowIdx].filter(p => p.type === "attribute" && p.tag === attribute_tag)).slice()
        const lastIdx = rowIdcsOrdered.at(-1)
        const diff = (n_samples + 1) - lastIdx
        const n_repeat = _.toInteger((diff) / rowIdcs.length + 0.5)
        const fillValues = Array(n_repeat).fill(selection).flat();
        _.forEach(_.range(diff), idx => {  
            const rowIndex = lastIdx + 1 + idx 
            const id = submission.referenceIDs[rowIndex] 
            if (id !== undefined) { 
                const v = addIDToHierarchy(_.cloneDeep(fillValues.at(idx % rowIdcsOrdered.length)), id)
                d[rowIndex] = [...d[rowIndex].filter(p => p.type === "attribute" && p.tag !== attribute_tag), ...v]
               
            }
        })
        update({ attributeTable: d });
    }

    const onReplicateChange = (rowIdcs, replicate, patternIndex) => {
        let reps = [...submission.replicates]
        let numberSamples = submission.sampleNames.length
        if (reps.length === 0) {
            reps = Array(numberSamples).fill(undefined)
        }
        if (reps.length < numberSamples) {
            reps = [...reps, ...Array(numberSamples - reps.length).fill(undefined)]
        }

        if (_.isNumber(replicate)) {
            
            rowIdcs.filter(rowIndex => rowIndex < numberSamples).forEach(rowIndex => reps[rowIndex] = replicate)
        }
        else {
            
            if (patternIndex === 0) {

                let repsByPattern = _.range(numberReplicates).map(rep => rep + 1)
                reps = reps.map((value, idx) => repsByPattern[idx % repsByPattern.length])   

            }

            else if (patternIndex === 1) {
                const repetitions = _.toInteger(numberSamples / numberReplicates+0.5)
                reps = _.flatten(_.range(numberReplicates).map(repIdx => Array(repetitions).fill(repIdx+1)))
            }
        }
        update({ replicates: reps });
    }


    /**
     * @description Pastes replicate numbers (e.g. copied from Excel) into the replicate
     * column. The maximum pasted value is set as the submission's number of replicates.
     * If there are more values than selected rows, the values are filled downwards
     * starting at the first selected row (Excel-like).
     * @param {Number[]} values - One replicate number per row (excess values fill further rows).
     * @param {Number[]} rowIdces - The row indices the replicates are pasted into.
     */
    const onPasteReplicates = (values, rowIdces) => {

        if (!_.isArray(values) || values.length === 0) return
        if (!_.isArray(rowIdces) || rowIdces.length === 0) return

        const replicates = values.map(value => _.toInteger(value))
        if (replicates.some(replicate => _.isNaN(replicate))) return

        const numberSamples = submission.sampleNames.length
        let reps = [...submission.replicates]
        if (reps.length < numberSamples) {
            reps = [...reps, ...Array(numberSamples - reps.length).fill(undefined)]
        }

        const firstRow = _.min(rowIdces)
        const targetRows = replicates.length > rowIdces.length
            ? _.range(firstRow, firstRow + replicates.length)
            : rowIdces

        _.forEach(targetRows, (rowIndex, idx) => {
            if (rowIndex < numberSamples) reps[rowIndex] = replicates[idx]
        })

        update({ replicates: reps, numberReplicates: _.max(replicates) });
    }

    const onSampleAttrRemove = (path, rowIdces, referenceID) => {
        let d = submission.attributeTable.slice()
        //handles the removal of a samples attributes
        if (!_.isArray(rowIdces)) return
        rowIdces
            .filter(rowIndex => rowIndex < submission.sampleNames.length)
            .forEach(rowIndex => {
   
                deleteByPath(d[rowIndex], path, false)
            })
    
        update({ attributeTable: d });
    }

    /**
     * Get the selection children from the attribute table by the given path and row index.
     * @param {Object[]} path - The path to find the selection [{type, tag, id, children : [type, tag, id, children]},...]
     * @param {Number} rowIdx The row index in the attribute table to get the correct data. 
     * @returns 
     */
    const getSelectionByPath = (path, rowIdx, ignore_id = false) => {
        let d = submission.attributeTable.slice()
        return findChildrenByPath(d[rowIdx], path, ignore_id)
    }


    /**
     * Inserts a selected trait into the table data at the given path for the selected row indices.
     * @param {Object[]} path - The path to find the selection [{type, tag, id, children : [type, tag, id, children]},...]
     * @param {Number[]} rowIdces - The row indices in the attribute table to insert the selection.
     * @param {Number} single_child_level - The level of the child to insert.
     * @param {Boolean} single_child_type - Whether to insert a single child type. (e.g. deleting the rest.)
     * @param {Boolean} join_values - Whether to join the values.
     * @param {Boolean} forceInsert - Whether to force the insert.
     * @param {Boolean} singleTrait - Whether selection allows only a single trait
     */
    const onSampleTraitSelection = (path, rowIdces, enforceSingleVariantPerGroup = false, replaceChildrenAtLeaf = false, singleTrait = false, enforceAtLevel = 1) => {
        let d = submission.attributeTable.slice()
        rowIdces
            .filter(rowIndex => rowIndex < submission.sampleNames.length)
            .filter(rowIndex => !checkPathExists(d[rowIndex], path, false))
            .forEach(rowIndex => {
                 findAndInsertTree(d[rowIndex], addIDToPath(path, submission.referenceIDs[rowIndex]), {
                     enforceSingleVariantPerGroup ,
                     enforceAtLevel,
                     replaceChildrenAtLeaf,
                     singleTrait
                        })
            })
        update({ attributeTable: d });
    }

    /**
     * @description Pastes previously copied attribute subtrees into the given rows.
     * The copied hierarchies are deep-cloned per target row so that no objects or
     * arrays are shared between rows. Shared children arrays would make edits in one
     * sample mutate the subtrees of other samples.
     * @param {String} attribute_tag 
     * @param {Number[]} copiedRows - The row indices the values were copied from.
     * @param {Number[]} rowIdces - The row indices the values are pasted into.
     */
    const onPasteRowsForAttribute = (attribute_tag, copiedRows, rowIdces) => {

        if (!_.isArray(copiedRows) || copiedRows.length === 0) return

        let d = submission.attributeTable.slice()
        const selection = copiedRows.map(rowIdx => d[rowIdx].filter(p => p.type === "attribute" && p.tag === attribute_tag)).slice()

        _.forEach(rowIdces, (rowIndex, idx) => {  
            
            const id = submission.referenceIDs[rowIndex] 
            if (id !== undefined) { 
                const v = addIDToHierarchy(_.cloneDeep(selection.at(idx % copiedRows.length)), id)
                d[rowIndex] = [...d[rowIndex].filter(p => p.type === "attribute" && p.tag !== attribute_tag), ...v]
               
            }
        })

        update({ attributeTable: d });
    }

    /**
     * @description Pastes a column of values (e.g. copied from Excel) into the input
     * of the given rows. The values are assigned to the trait that is already selected
     * in each row under the given attribute (e.g. "Mouse ID").
     * @param {String} attribute_tag 
     * @param {String[]} values - One value per row (excess values are ignored).
     * @param {Number[]} rowIdces - The row indices the values are pasted into.
     */
    /**
     * @description Pastes a column of values (e.g. copied from Excel) into the given
     * input field of the given rows. If there are more values than selected rows, the
     * values are filled downwards starting at the first selected row (Excel-like).
     * @param {String} attribute_tag - The sample attribute (table column).
     * @param {Object} field - The input field (path, attribute_tag, trait_tag) the values are pasted into.
     * @param {String[]} values - One value per row (excess values fill further rows).
     * @param {Number[]} rowIdces - The row indices the values are pasted into.
     */
    const onPasteValuesForAttribute = (attribute_tag, field, values, rowIdces) => {

        if (!_.isArray(values) || values.length === 0) return
        if (!_.isArray(rowIdces) || rowIdces.length === 0) return
        if (!_.isObject(field) || !_.isArray(field.path) || field.path.length === 0) return

        let d = submission.attributeTable.slice()

        // Excel-like: fill downwards from the first selected row for all pasted values.
        const firstRow = _.min(rowIdces)
        const targetRows = values.length > rowIdces.length
            ? _.range(firstRow, firstRow + values.length)
            : rowIdces

        _.forEach(targetRows, (rowIndex, idx) => {
            const value = values[idx]
            if (value === undefined || rowIndex >= submission.sampleNames.length) return

            const rowFieldPath = resolveRowInputField(d[rowIndex], attribute_tag, field)
            findAndInsertTree(d[rowIndex], addIDToPath([
                { type: "attribute", tag: attribute_tag },
                ...rowFieldPath.map((t, fieldIdx) => fieldIdx === rowFieldPath.length - 1
                    ? { type: t.type, tag: t.tag, value }
                    : { type: t.type, tag: t.tag })
            ], submission.referenceIDs[rowIndex]), {})
        })

        update({ attributeTable: d });
    }

    /**
     * @description Pastes previously copied genotype tags into the given rows.
     * @param {Number[]} copiedRows - The row indices the genotypes were copied from.
     * @param {Number[]} rowIdces - The row indices the genotypes are pasted into.
     */
    const onPasteRowsForGenotype = (copiedRows, rowIdces) => {

        if (!_.isArray(copiedRows) || copiedRows.length === 0) return

        let genotypes = submission.genotypes.slice()
        const selection = copiedRows.map(rowIdx => _.isArray(genotypes[rowIdx]) ? genotypes[rowIdx].slice() : []).slice()

        _.forEach(rowIdces, (rowIndex, idx) => {
            if (rowIndex < submission.sampleNames.length) {
                genotypes[rowIndex] = selection.at(idx % copiedRows.length).slice()
            }
        })

        update({ genotypes });
    }

    /**
     * @description Repeats the genotypes of the selected rows over all following rows.
     * The pattern of the selected rows is cycled until the last sample.
     * @param {Number[]} rowIdcs - The row indices whose genotypes are repeated.
     */
    const onRepeatRowsForGenotype = (rowIdcs) => {

        if (!_.isArray(rowIdcs) || rowIdcs.length === 0) return

        const rowIdcsOrdered = rowIdcs.slice().sort((a, b) => a - b)

        let genotypes = submission.genotypes.slice()
        const selection = rowIdcsOrdered.map(rowIdx => _.isArray(genotypes[rowIdx]) ? genotypes[rowIdx].slice() : []).slice()
        const lastIdx = rowIdcsOrdered.at(-1)
        const diff = submission.sampleNames.length - lastIdx - 1

        _.forEach(_.range(diff), idx => {
            const rowIndex = lastIdx + 1 + idx
            genotypes[rowIndex] = selection.at(idx % rowIdcsOrdered.length).slice()
        })

        update({ genotypes });
    }

    
    /**
     * 
     * @param {Number} sampleAttrIdx 
     * @param {String} attribute_tag
     */
    /**
     * @description Inserts a complete trait subtree (including child attribute values, e.g.
     * "EtBr (20 µM, 15 h)") from a "Used in other rows" entry into the selected rows.
     * The subtree is deep-cloned per row and merged under the attribute node in a single update.
     * @param {String} attribute_tag - The sample attribute (table column).
     * @param {Object} subtree - The trait node with children and values.
     * @param {Number[]} rowIdces - The target row indices.
     */
    const onSampleSubtreeSelection = (attribute_tag, subtree, rowIdces) => {
        if (!_.isString(attribute_tag) || !_.isObject(subtree) || !_.isArray(rowIdces)) return
        let d = submission.attributeTable.slice()
        rowIdces
            .filter(rowIndex => rowIndex < submission.sampleNames.length)
            .forEach(rowIndex => {
                const id = submission.referenceIDs[rowIndex]
                if (id === undefined) return
                const source = addIDToHierarchy([_.cloneDeep(subtree)], id)[0]
                const attributeNode = d[rowIndex].find(p => p.type === "attribute" && p.tag === attribute_tag)
                if (attributeNode) {
                    if (!_.isArray(attributeNode.children)) attributeNode.children = []
                    mergeSubtreeInto(attributeNode.children, source)
                } else {
                    d[rowIndex].push({ type: "attribute", tag: attribute_tag, id, children: [source] })
                }
            })
        update({ attributeTable: d });
    }

    const onSampleAttributeSelect = (sampleAttrIdx, attribute_tag) => {
        let sampleAttrs = [...submission.samplesAttributes]
        // each sample attribute may be used only once - ignore a tag already assigned to another column
        if (sampleAttrs.some((tag, idx) => idx !== sampleAttrIdx && tag === attribute_tag)) return
        let sampleAttr = sampleAttrs[sampleAttrIdx]

        sampleAttrs[sampleAttrIdx] = attribute_tag
        if (sampleAttr !== attribute_tag) {
            update({ samplesAttributes: sampleAttrs})
            return 
        }
        update({ samplesAttributes: sampleAttrs})
    }

    const checkAttributeRequiredTraits = (attribute_tag, trait_tags, referenceID, rowIndex, track_path) => {
        return _.some(track_path.map(p => p.type === "trait" && trait_tags.includes(p.tag)))
    }

    /**
     * 
     * @param {Number} sampleAttrIdx - The index of the sample attribute that should be deleted.
     * @returns 
     */
    const removeSampleAttrByIndex = (sampleAttrIdx) => {
        //remove grouping by groupingIdx
        let sampleAttrs = submission.samplesAttributes.slice()
        let attributeTable = submission.attributeTable.slice()
        const updatedSampleAttrs = submission.samplesAttributes.filter((attribute_tag, idx) => idx !== sampleAttrIdx)
        //remove attribute from attribibuteTable
        let attribute_tag = sampleAttrs[sampleAttrIdx]
        let path = [{ type: "attribute", tag: attribute_tag }]
        _.range(attributeTable.length).forEach(rowIndex => deleteByPath(attributeTable[rowIndex], path, true))
            

        update({ samplesAttributes: updatedSampleAttrs, attributeTable })
        }

    /**
     * @description Resets the alert. 
     */
    const resetAlert = () => {
        // close the alert 
        setAlertProps(prevValues => { return { ...prevValues, isOpen: false } })
    }

    
    return (
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, overflow: "hidden" }}>
            <Alert style={{ minWidth: "700px" }} canEscapeKeyCancel={true} canOutsideClickCancel={true}
                onConfirm={resetAlert} onClose={resetAlert} {...alertProps} />

            <SamplesAttributes
                submission_tag={submission.tag}
                referenceIDs={submission.referenceIDs}
                sampleNames={submission.sampleNames}
                attributeTable={submission.attributeTable}
                rerenderTableDependency={submission.rerenderTableDependency}
                onSampleTraitSelection={onSampleTraitSelection}
                onTagRemove={onSampleAttrRemove}
                onPasteRowsInAttribute = {onPasteRowsForAttribute}
                onSampleSubtreeSelection={onSampleSubtreeSelection}
                onPasteRowsInGenotype = {onPasteRowsForGenotype}
                onRepeatRowsInGenotype = {onRepeatRowsForGenotype}
                onPasteValuesInAttribute = {onPasteValuesForAttribute}
                    {...{
                        // attributes: attributesAllowedForDataset,
                    genotypes : submission.genotypes,
                    getSelectionByPath,
                    addSampleAttr,
                    clearColumnByAttributeTag,
                    clearGenotypeColumn,
                    clearAttributeTableByRowIndex,
                    onSampleAttributeSelect,
                    checkAttributeRequiredTraits ,
                    removeSampleAttrByIndex,
                    groupings: submission.samplesAttributes,
                    genotypeAttributes : submission.genotypeAttributes,
                    // onFeatureSelection,
                    numberReplicates: numberReplicates !==undefined? _.toNumber(numberReplicates) :_.uniq(submission.replicates).length,
                    replicates: submission.replicates,
                    onReplicateChange,
                    onPasteReplicates,
                    handleGenotypeSelection,
                    repeatSelection,
                    selected_proteome_tags
                        }} />
            </div>
    )
}



