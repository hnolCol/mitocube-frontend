import PropTypes from "prop-types"

import { Column, Table2, ColumnHeaderCell, SelectionModes, Cell,} from "@blueprintjs/table"
import { Menu, MenuItem, Tag, Button, MenuDivider, Popover } from "@blueprintjs/core"
import { memo, useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query"
import _ from "lodash"

import { ReplicateMenu } from "./menu/ReplicateMenu"
import { AttributeContextMenuSearch } from "./menu/AttributeMenu"
import { collectInputFields } from "./SamplesAttributeWrapper"
import { GenotypeContextMenu } from "./menu/GenotypeMenu"
import { TraitWithValueInput } from "../../../../core/base/tags/TraitWithValueInput"

import { api } from "@/api"
import { AttributeInput } from "../../../../core/input/api/AttributeInput"
import { AddGenotypeDialog } from "../../../../admin/genotypes/AddGentoypeDialog"
import { GenotypeText } from "../../../../admin/genotypes/GentotypeText"
import "./sa.css"

const getSampleAttrIndex = (columnIndex) => columnIndex - 3;

const FIXED_COLUMN_WIDTHS = [150, 150, 150];
const MIN_ATTRIBUTE_COLUMN_WIDTH = 150;
const ADD_COLUMN_WIDTH = 60;
const HIDDEN_COLUMN_WIDTH = 40;

// stable key per attribute column: the attribute tag once defined, else the column position
const getAttributeColumnKey = (sampleAttrIndex, groupings) => {
    const attribute_tag = groupings[sampleAttrIndex]
    return _.isString(attribute_tag) && attribute_tag.length > 0 ? attribute_tag : `__idx_${sampleAttrIndex}`
}

const isAttributeColumnHidden = (sampleAttrIndex, groupings, hiddenColumns) =>
    hiddenColumns.has(getAttributeColumnKey(sampleAttrIndex, groupings))

function useContainerWidth() {
    const containerRef = useRef(null);
    const [containerWidth, setContainerWidth] = useState(0);

    useEffect(() => {
        const element = containerRef.current;
        if (!element) return undefined;

        const updateWidth = () => setContainerWidth(element.clientWidth);
        updateWidth();

        const observer = new ResizeObserver(updateWidth);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    return [containerRef, containerWidth];
}

const getDynamicColumnWidth = (containerWidth, groupings, hiddenColumns) => {
    const fixedWidth = FIXED_COLUMN_WIDTHS.reduce((sum, width) => sum + width, 0);
    const hiddenCount = groupings.reduce(
        (count, _, idx) => count + (isAttributeColumnHidden(idx, groupings, hiddenColumns) ? 1 : 0),
        0
    );
    const numVisibleDynamicColumns = groupings.length - hiddenCount + 1; // + add column
    const availableWidth = Math.max(containerWidth - fixedWidth - hiddenCount * HIDDEN_COLUMN_WIDTH, 0);
    return Math.max(
        MIN_ATTRIBUTE_COLUMN_WIDTH,
        Math.floor(availableWidth / Math.max(numVisibleDynamicColumns, 1))
    );
};

const getGridColumnKey = (columnIndex, groupings) =>
    columnIndex < FIXED_COLUMN_WIDTHS.length
        ? `fixed_${columnIndex}`
        : getAttributeColumnKey(getSampleAttrIndex(columnIndex), groupings)

// Row heights are derived from the selection data instead of measuring the rendered DOM:
// Blueprint's virtualized table mounts/unmounts cells while scrolling, and measuring
// heights on every mount feeds back into the table layout, which makes scrolling jump.
// Data-derived heights only change when the user edits data, never while scrolling.
const DEFAULT_ROW_HEIGHT = 60
// one rendered line (trait tag row or input row incl. the unit dropdown); deliberately the
// same for value-bearing and empty traits so typing a value never changes the estimated height
const ROW_PX = 28
const TRAIT_BLOCK_MARGIN_PX = 6
const NESTED_BLOCK_PX = 10
// a trait-selection (non-input) item additionally renders a TraitInput search row and paddings
const TRAIT_SELECTION_EXTRA_PX = 32
const CELL_BASE_PX = 8
const GENOTYPE_TAG_PX = 90
const GENOTYPE_ROW_PX = 26

// The rendered cells (TraitWithValueInput / TraitChildSelection) mount an item for EVERY
// selectable child attribute of a selected trait - also for the ones not selected yet - so the
// estimator must count them too. Their list and properties come from the same react-query
// cache entries the cells fetch (stable keys, staleTime Infinity): the estimator reads them
// via the queryClient and recomputes when the cache changes (see attributeMeta below).
const ATTRIBUTE_META_QUERY_KEYS = new Set(["getAttribute", "getAttributeChildren", "traitCountByAttributeTag", "getRequiredTraits", "getRequiredTraitOwners"])

// cache key ignoring the per-row reference id so bulk-pasted identical subtrees share one computation
const getTraitBlockCacheKey = (traitNode) =>
    `${traitNode.tag}|${traitNode.value ?? ""}|${(_.isArray(traitNode.children) ? traitNode.children : [])
        .map(c => `${c.type}|${c.tag}|${c.value ?? ""}|${c.type === "trait" ? `[${getTraitBlockCacheKey(c)}]` : ""}`)
        .join(";")}`

// a compact child-attribute item renders as one line and can share a grid row with another
// compact item (the two-column grid); only items with nested trait subtrees render full width.
// Compactness is derived from the structure (nested attributes), never from trait values,
// so entering a value cannot re-pair items and change the estimated height.
const isCompactChildItem = (childAttribute) => {
    const traits = _.isArray(childAttribute.children) ? childAttribute.children.filter(c => c.type === "trait") : []
    return traits.every(t => !(_.isArray(t.children) && t.children.some(c => c.type === "attribute")))
}

const getChildItemHeight = (childAttribute, cache) => {
    const traits = _.isArray(childAttribute.children) ? childAttribute.children.filter(c => c.type === "trait") : []
    if (traits.length === 0) return ROW_PX
    // compact input items render their (unit) traits inline on the input line;
    // trait-selection items additionally render a TraitInput search row
    if (isCompactChildItem(childAttribute)) return ROW_PX
    return TRAIT_SELECTION_EXTRA_PX + traits.reduce((sum, trait) => sum + getTraitBlockHeight(trait, cache), 0)
}

// two-column grid: consecutive compact items share a row (the taller wins),
// full-width items flush the pending pair and occupy their own row
const getChildItemsHeight = (childAttributes, cache) => {
    let total = 0
    let pendingCompact = 0
    childAttributes.forEach(childAttribute => {
        if (isCompactChildItem(childAttribute)) {
            if (pendingCompact > 0) {
                total += Math.max(pendingCompact, getChildItemHeight(childAttribute, cache))
                pendingCompact = 0
            } else {
                pendingCompact = getChildItemHeight(childAttribute, cache)
            }
        } else {
            total += pendingCompact + getChildItemHeight(childAttribute, cache)
            pendingCompact = 0
        }
    })
    return total + pendingCompact
}

const getTraitBlockHeight = (traitNode, cache) => {
    const cacheKey = getTraitBlockCacheKey(traitNode)
    const cached = cache.get(cacheKey)
    if (cached !== undefined) return cached

    const childAttributes = _.isArray(traitNode.children) ? traitNode.children.filter(c => c.type === "attribute") : []
    const height = childAttributes.length > 0
        ? ROW_PX + getChildItemsHeight(childAttributes, cache) + NESTED_BLOCK_PX
        : ROW_PX

    cache.set(cacheKey, height)
    return height
}

// --- attribute-metadata-aware estimation: also counts the selectable-but-unselected children ---

// mirrors TraitChildSelection: an unselected child attribute is hidden while its required
// traits are not satisfied along the path (only required traits owned by an attribute of
// the current parent hierarchy apply)
const isUnselectedChildVisible = (entry, path) => {
    if (!_.isObject(entry) || !_.isArray(entry.requiredTraits) || entry.requiredTraits.length === 0) return true
    const pathAttributeTags = path.filter(p => p.type === "attribute").map(p => p.tag)
    const pathTags = path.map(p => p.tag)
    const owners = entry.requiredTraitOwners
    const applicable = entry.requiredTraits.filter(required_tag => {
        const ownerTags = owners?.[required_tag]
        if (!_.isArray(ownerTags)) return true
        return ownerTags.some(ownerTag => (pathAttributeTags.length > 0 ? pathAttributeTags : pathTags).includes(ownerTag))
    })
    if (applicable.length === 0) return true
    return _.intersection(applicable, pathTags).length === entry.requiredTraits.length
}

// an input child item renders the text input row plus, if the attribute carries traits
// (e.g. units), the trait selection row; a trait-selection child renders its search row.
// Deliberately the same for selected and unselected items so selecting cannot change the height.
const getChildItemBaseHeight = (tag, entry) => {
    if (tag === "att_protein") return 3 * ROW_PX // FeatureInput + proteome selection + status line
    if (_.isObject(entry?.attribute) && entry.attribute.allow_input) {
        return ROW_PX + (_.isNumber(entry.traitCount) && entry.traitCount > 0 ? ROW_PX : 0)
    }
    return TRAIT_SELECTION_EXTRA_PX
}

// mirrors TraitChildSelection's spanFullWidth: input items (except the protein feature
// selection) share the two-column grid, trait-selection items span the full width
const isCompactChildItemByMeta = (tag, entry) => {
    if (!_.isObject(entry?.attribute)) return undefined // attribute not loaded yet
    return entry.attribute.allow_input === true && tag !== "att_protein"
}

const getSelectedChildItemHeightMeta = (childNode, tag, path, cache, meta) => {
    const entry = meta.get(tag)
    const traits = _.isArray(childNode.children) ? childNode.children.filter(c => c.type === "trait") : []
    const base = getChildItemBaseHeight(tag, entry)
    if (tag === "att_protein") return base + ROW_PX // "Proteome: ..." summary line
    if (_.isObject(entry?.attribute) && entry.attribute.allow_input) return base
    // trait-selection child: one nested trait block per selected trait below the search row
    return base + traits.reduce((sum, trait) =>
        sum + getTraitBlockHeightMeta(trait, tag, [...path, { type: "attribute", tag }, { type: "trait", tag: trait.tag }], cache, meta), 0)
}

// the trait block rendered for a selected trait: the trait line plus one item for EVERY
// selectable child attribute of its owning attribute (selected and unselected ones)
const getTraitBlockHeightMeta = (traitNode, attributeTag, path, cache, meta) => {
    const cacheKey = `${attributeTag}|${getTraitBlockCacheKey(traitNode)}`
    const cached = cache.get(cacheKey)
    if (cached !== undefined) return cached

    const entry = meta.get(attributeTag)
    const selectedByTag = {}
    ;(_.isArray(traitNode.children) ? traitNode.children : []).forEach(c => {
        if (c.type === "attribute") selectedByTag[c.tag] = c
    })

    let items
    if (_.isArray(entry?.childTags)) {
        items = entry.childTags.map(tag => {
            const childEntry = meta.get(tag)
            const selected = selectedByTag[tag]
            if (selected) {
                return {
                    compact: isCompactChildItemByMeta(tag, childEntry) ?? isCompactChildItem(selected),
                    height: getSelectedChildItemHeightMeta(selected, tag, path, cache, meta)
                }
            }
            // the selectable-but-unselected children render their input/search row too
            if (!isUnselectedChildVisible(childEntry, path)) return null
            return {
                compact: isCompactChildItemByMeta(tag, childEntry) ?? true,
                height: getChildItemBaseHeight(tag, childEntry)
            }
        }).filter(Boolean)
    } else {
        // attribute metadata not fetched yet: fall back to the selected children only
        items = Object.values(selectedByTag).map(node => ({
            compact: isCompactChildItem(node),
            height: getChildItemHeight(node, cache)
        }))
    }

    let total = 0
    let pendingCompact = 0
    items.forEach(item => {
        if (item.compact) {
            if (pendingCompact > 0) {
                total += Math.max(pendingCompact, item.height)
                pendingCompact = 0
            } else {
                pendingCompact = item.height
            }
        } else {
            total += pendingCompact + item.height
            pendingCompact = 0
        }
    })
    const childrenHeight = total + pendingCompact
    const height = childrenHeight > 0
        ? ROW_PX + childrenHeight + NESTED_BLOCK_PX
        : ROW_PX

    cache.set(cacheKey, height)
    return height
}

const getAttributeCellHeight = (attributeNode, attributeTag, cache, meta) => {
    const traits = _.isArray(attributeNode?.children) ? attributeNode.children.filter(c => c.type === "trait") : []
    if (traits.length === 0) return 0
    return traits.reduce((sum, trait) =>
        sum + getTraitBlockHeightMeta(trait, attributeTag, [{ type: "attribute", tag: attributeTag }, { type: "trait", tag: trait.tag }], cache, meta)
        + TRAIT_BLOCK_MARGIN_PX, 0) + CELL_BASE_PX
}
const getGroupingInfoByColumnIndex = (columnIndex, groupings) => groupings[getSampleAttrIndex(columnIndex)];
const getGroupingAttributeByColumnIndex = (columnIndex, groupings) => getGroupingInfoByColumnIndex(columnIndex, groupings);

/**
 * @description Collects all descendant trait branches of a selected trait node with their
 * values, e.g. [{attribute_tag: "att_concentration", trait_tag: "µM", value: 20},
 * {attribute_tag: "att_duration", trait_tag: "h", value: 15}] - used to label "Used in other rows"
 * entries as e.g. "EtBr (20 µM, 15 h)". The walk is recursive, so child traits selected under
 * deeper child attributes are collected too; each branch carries the full trait path from the
 * top trait down, so deeply nested setups are labeled completely and distinctly.
 * @param {Object} traitNode - A selected trait node of an attribute.
 * @returns {{attribute_tag: String, trait_tag: String, value: *, path: {trait_tag: String, value: *}[]}[]}
 */
const collectSubtreeBranches = (traitNode) => {
    const branches = []
    const walk = (node, path) => {
        _.forEach(node.children, childAttr => {
            if (!_.isObject(childAttr) || childAttr.type !== "attribute") return
            _.forEach(childAttr.children, childTrait => {
                if (!_.isObject(childTrait) || childTrait.type !== "trait") return
                const childPath = [...path, { trait_tag: childTrait.tag, value: childTrait.value }]
                branches.push({ attribute_tag: childAttr.tag, trait_tag: childTrait.tag, value: childTrait.value, path: childPath })
                walk(childTrait, childPath)
            })
        })
    }
    walk(traitNode, [])
    return branches
}

const subtreeSignature = (node) => JSON.stringify({
    tag: node.tag,
    type: node.type,
    value: node.value ?? null,
    children: _.isArray(node.children) ? node.children.map(subtreeSignature) : []
})

/**
 * @description Collects the used entries for the "Used in other rows" menu: one entry per
 * top-level trait selected under the attribute in another row, carrying the full trait subtree
 * (deep-cloned, including child attribute values) so that selecting the entry copies the values too.
 * Entries are deduplicated by trait tag + subtree signature, so e.g. "EtBr (20 µM, 15 h)" and
 * "EtBr (5 µM, 15 h)" appear as separate entries.
 * @param {Object[]} traitNodes - The selected trait nodes of an attribute node in another row.
 * @returns {{trait_tag: String, subtree: Object, branches: Object[], signature: String}[]}
 */
const collectUsedTraitSubtrees = (traitNodes) => {
    if (!_.isArray(traitNodes)) return []
    return traitNodes
        .filter(c => _.isObject(c) && c.type === "trait" && _.isString(c.tag))
        .map(traitNode => ({
            trait_tag: traitNode.tag,
            subtree: _.cloneDeep(traitNode),
            branches: collectSubtreeBranches(traitNode),
            signature: `${traitNode.tag}|${subtreeSignature(traitNode)}`
        }))
}

function useSampleTableSelection() {
    const [selectedRows, setSelectedRows] = useState([]);
    const [copiedRows, setCopiedRows] = useState([]);

    return {
        selectedRows,
        copiedRows,
        setSelectedRows,
        setCopiedRows,
    }
}

const AttributeSelectionHeader = memo(function AttributeSelectionHeader({
    selected_attribute_tag,
    sampleAttrIndex,
    onSampleAttributeSelect,
    disabled = false,
    emptyText = "",
    exclude_tags = [] }) {
   
    const {data : attribute} = api.attributes.queryAttributes.useGetAttribute({tag : selected_attribute_tag},{enabled : typeof selected_attribute_tag === "string", staleTime : Infinity})
    const attributeSelected = _.isObject(attribute) && attribute?.text
    return (
        <div style={{marginRight : "2rem"}}>
            {<AttributeInput {...{
                text: attributeSelected ? attribute.text : emptyText,
                attribute_groups : ["sample"],
                min_state: 0, disabled,
                include_traits: true,
                exclude_tags,
                onItemSelect: (attribute_tag) => onSampleAttributeSelect(sampleAttrIndex, attribute_tag)
            }} />}
        </div>
    )
})

const AttributeMenuLabel = memo(function AttributeMenuLabel({ attribute_tag }) {
    const { data: attribute } = api.attributes.queryAttributes.useGetAttribute({ tag: attribute_tag }, { enabled: _.isString(attribute_tag), staleTime: Infinity })
    if (_.isString(attribute_tag) && attribute_tag.length > 0) {
        return <span>{_.isObject(attribute) && attribute.text ? `${attribute.text} (${attribute_tag})` : attribute_tag}</span>
    }
    return <span>Sample Attribute</span>
})


SamplesAttributes.propTypes = {

    sampleNames: PropTypes.arrayOf(PropTypes.string).isRequired,
    replicates: PropTypes.arrayOf(PropTypes.number),
    rerenderTableDependency: PropTypes.oneOfType([PropTypes.number, PropTypes.arrayOf(PropTypes.number)]),
    numberReplicates: PropTypes.number.isRequired,
}

function SamplesAttributes({
    submission_tag,
    referenceIDs,
    sampleNames,
    attributeTable = [],
    getSelectionByPath,
    groupings = [],
    onSampleTraitSelection,
    addSampleAttr,
    onSampleAttributeSelect,
    onTagRemove ,
    removeSampleAttrByIndex,
    clearColumnByAttributeTag,
    clearGenotypeColumn,
    clearAttributeTableByRowIndex,
    rerenderTableDependency = 0,
    onReplicateChange,
    onPasteReplicates,
    replicates = [],
    numberReplicates = 0,
    genotypes,
    handleGenotypeSelection,
    onPasteRowsInGenotype,
    onRepeatRowsInGenotype,
    onPasteValuesInAttribute,
    repeatSelection,
    onPasteRowsInAttribute,
    onSampleSubtreeSelection,
    checkAttributeRequiredTraits,
    selected_proteome_tags
    }) {

    
    
     /**
     * @description Handles the selection based on the selection region. 
     * @param {import("@blueprintjs/table").Region} selectedRegion 
     * @returns 
     */
    const handleSelection = useCallback((regions) => {
        if (!regions?.length) return;

        const rows = [
            ...new Set(
                regions.flatMap(region => {
                    if (!region.rows) return [];

                    const [start, end] = region.rows;

                    return Array.from(
                        { length: end - start + 1 },
                        (_, i) => start + i
                    );
                })
            ),
        ];

        setSelectedRows(currentRows =>
            _.isEqual(currentRows, rows) ? currentRows : rows
        );
    }, []);


    
    const { selectedRows, copiedRows, setSelectedRows, setCopiedRows } = useSampleTableSelection()

    const [isGenotypeDialogOpen, setIsGenotypeDialogOpen] = useState(false)

    // attribute columns hidden via the "more" menu (keyed by attribute tag / position, session-only)
    const [hiddenColumns, setHiddenColumns] = useState(() => new Set())

    const isColumnHidden = useCallback((columnIndex) =>
        isAttributeColumnHidden(getSampleAttrIndex(columnIndex), groupings, hiddenColumns),
    [groupings, hiddenColumns])

    const toggleColumnHidden = useCallback((columnIndex) => {
        const key = getAttributeColumnKey(getSampleAttrIndex(columnIndex), groupings)
        setHiddenColumns(current => {
            const next = new Set(current)
            if (next.has(key)) next.delete(key)
            else next.add(key)
            return next
        })
    }, [groupings])

    
    const selectedSampleTags = useMemo(
        () => selectedRows.map(r => sampleNames[r]),
        [selectedRows, sampleNames]
    );

    // attribute tags already assigned to a column - excluded from the header menus so an
    // attribute cannot be selected twice (each sample attribute may be used only once)
    const usedAttributeTags = useMemo(
        () => _.isArray(groupings) ? groupings.filter(g => _.isString(g) && g.length > 0) : [],
        [groupings]
    );
    
    /**
     * 
     * @param {Number} columnIndex 
     * @returns 
     */
    const isGroupingAttributeDefined = useCallback((columnIndex) => {
        const groupingAttribute = getGroupingAttributeByColumnIndex(columnIndex, groupings)
        if (typeof groupingAttribute !== "string") return [false, undefined]
        return [true, groupingAttribute]
    }, [groupings])
    
    /**
     * @description Collects the row indices whose cells are still blank in the given
     * column (no replicate, no genotype, or no trait selected under the attribute).
     * @param {Number} columnIndex
     * @returns {Number[]}
     */
    const getBlankRowsForColumn = useCallback((columnIndex) => {
        const numberSamples = sampleNames.length
        if (columnIndex === 1) {
            return _.range(numberSamples).filter(rowIndex => replicates[rowIndex] === undefined)
        }
        if (columnIndex === 2) {
            return _.range(numberSamples).filter(rowIndex => !_.isArray(genotypes[rowIndex]) || genotypes[rowIndex].length === 0)
        }
        const [attributeDefined, attribute_tag] = isGroupingAttributeDefined(columnIndex)
        if (!attributeDefined) return []
        return _.range(numberSamples).filter(rowIndex => {
            const row = attributeTable[rowIndex]
            const attributeNode = _.isArray(row) ? row.find(p => p.type === "attribute" && p.tag === attribute_tag) : undefined
            return !_.isArray(attributeNode?.children) || attributeNode.children.filter(c => c.type === "trait").length === 0
        })
    }, [attributeTable, genotypes, isGroupingAttributeDefined, replicates, sampleNames.length])

    const { mutate } = api.samples.core.useInsertSampleGenotype()

    const [containerRef, containerWidth] = useContainerWidth()

    // attribute metadata (selectable children, input/trait-selection type, trait count, required
    // traits) is read from the react-query cache - the same entries the rendered cells fetch -
    // so the row-height estimator can also count the selectable-but-unselected child attributes.
    // The cache subscription recomputes the heights when the cells have fetched the metadata.
    const queryClient = useQueryClient()
    const [attributeMetaVersion, setAttributeMetaVersion] = useState(0)
    useEffect(() => {
        const unsubscribe = queryClient.getQueryCache().subscribe(event => {
            if (ATTRIBUTE_META_QUERY_KEYS.has(_.first(event.query.queryKey))) setAttributeMetaVersion(prev => prev + 1)
        })
        return unsubscribe
    }, [queryClient])
    const attributeMeta = useMemo(() => {
        const meta = new Map()
        const visit = tag => {
            if (!_.isString(tag) || tag.length === 0 || meta.has(tag)) return
            const childTags = queryClient.getQueryData(["getAttributeChildren", tag])
            meta.set(tag, {
                attribute: queryClient.getQueryData(["getAttribute", tag]),
                childTags,
                traitCount: queryClient.getQueryData(["traitCountByAttributeTag", tag]),
                requiredTraits: queryClient.getQueryData(["getRequiredTraits", tag]),
                requiredTraitOwners: queryClient.getQueryData(["getRequiredTraitOwners", tag]),
            })
            if (_.isArray(childTags)) childTags.forEach(visit)
        }
        const visitNode = node => {
            if (!_.isObject(node)) return
            if (node.type === "attribute" && _.isString(node.tag)) visit(node.tag)
            if (_.isArray(node.children)) node.children.forEach(visitNode)
        }
        groupings.forEach(visit)
        attributeTable.forEach(row => (_.isArray(row) ? row : []).forEach(visitNode))
        return meta
    }, [attributeTable, groupings, queryClient, attributeMetaVersion])

    // user-resized column widths persist and override the automatic calculation
    const [userColumnWidths, setUserColumnWidths] = useState({})

    const handleColumnWidthChanged = useCallback((columnIndex, width) => {
        if (!_.isNumber(columnIndex) || !_.isNumber(width)) return
        setUserColumnWidths(current => {
            const key = getGridColumnKey(columnIndex, groupings)
            if (current[key] === width) return current
            return { ...current, [key]: width }
        })
    }, [groupings])

    // the auto-computed dynamic width may only grow: transient container width changes
    // (e.g. a scrollbar toggling when data is entered) must never shrink columns again.
    // It is recomputed from scratch when the column structure changes.
    const dynamicColumnWidthRef = useRef({ structureKey: undefined, width: undefined })
    const columnWidths = useMemo(
        () => {
            const structureKey = groupings.map((attribute_tag, idx) =>
                isAttributeColumnHidden(idx, groupings, hiddenColumns) ? "hidden" : attribute_tag
            ).join("|")
            const computedWidth = getDynamicColumnWidth(containerWidth, groupings, hiddenColumns)
            if (dynamicColumnWidthRef.current.structureKey !== structureKey) {
                dynamicColumnWidthRef.current = { structureKey, width: computedWidth }
            } else {
                dynamicColumnWidthRef.current.width = Math.max(dynamicColumnWidthRef.current.width ?? 0, computedWidth)
            }
            const dynamicWidth = dynamicColumnWidthRef.current.width
            return [
                ...FIXED_COLUMN_WIDTHS,
                ...groupings.map((_, idx) => isAttributeColumnHidden(idx, groupings, hiddenColumns) ? HIDDEN_COLUMN_WIDTH : dynamicWidth),
                ADD_COLUMN_WIDTH,
            // a user-resized width only wins while it is larger than the calculated width
            ].map((width, columnIndex) => Math.max(width, userColumnWidths[getGridColumnKey(columnIndex, groupings)] ?? 0))
        },
        [containerWidth, groupings, hiddenColumns, userColumnWidths]
    )

    // row heights are derived from the selection data (see estimator above the component),
    // so they never change while scrolling - only when the user edits data
    // Blueprint requires rowHeights to contain exactly one entry per table row.
    const tableRowHeights = useMemo(
        () => {
            const genotypeColumnWidth = Math.max(_.nth(columnWidths, 2) ?? 0, 1)
            const traitBlockCache = new Map()
            return Array.from(
                { length: sampleNames.length },
                (unused, rowIndex) => {
                    const genotypeTags = _.isArray(genotypes?.[rowIndex]) ? genotypes[rowIndex] : []
                    const genotypeHeight = genotypeTags.length > 0
                        ? Math.max(1, Math.ceil((genotypeTags.length * GENOTYPE_TAG_PX) / genotypeColumnWidth)) * GENOTYPE_ROW_PX + CELL_BASE_PX
                        : 0
                    const attributeHeights = groupings.map((attribute_tag, attrIdx) => {
                        if (!_.isString(attribute_tag) || attribute_tag.length === 0) return 0
                        if (isAttributeColumnHidden(attrIdx, groupings, hiddenColumns)) return 0
                        const row = attributeTable[rowIndex]
                        const attributeNode = _.isArray(row) ? row.find(p => p.type === "attribute" && p.tag === attribute_tag) : undefined
                        return getAttributeCellHeight(attributeNode, attribute_tag, traitBlockCache, attributeMeta)
                    })
                    return Math.max(DEFAULT_ROW_HEIGHT, genotypeHeight, ...attributeHeights)
                }
            )
        },
        [attributeMeta, attributeTable, columnWidths, genotypes, groupings, hiddenColumns, sampleNames.length]
    )


    
    

    const renderBodyContextMenu = useCallback((r) => {
        // render context menu for attributes
        let targetColumns = r.target.cols
        let columnIndex = targetColumns[0]
        if (sampleNames.length === 0) return <Menu><MenuItem text="Set number of samples first." disabled={true} /></Menu>
        const blankRows = getBlankRowsForColumn(columnIndex)
        const onSelectBlankRows = () => setSelectedRows(blankRows)
        switch (columnIndex) {
            case 0:
                return <Menu><MenuItem text="Samples names" disabled={true} /></Menu>
            case 1:
                return <ReplicateMenu {...{ numberReplicates, onReplicateChange, onPasteReplicates, selectedRows, blankRows, onSelectBlankRows }} />;
            case 2:
                return <GenotypeContextMenu {...{ genotypes, selectedRows, handleGenotypeSelection, clearGenotypeColumn, copiedRows, onPaste: onPasteRowsInGenotype, onCopy: () => setCopiedRows(selectedRows), onRepeat: onRepeatRowsInGenotype, blankRows, onSelectBlankRows }} />;
            default: {

                //let sampleAttribute = groupings[getSampleAttrIndex(columnIndex)] //first column blocked
                const [attributeDefined, attribute_tag] = isGroupingAttributeDefined(columnIndex)

                if (!attributeDefined) return <Menu><MenuItem text="Please select attribute type first.." disabled={true} /></Menu>
                // traits selected under this attribute in the selected rows (marked in the menu)
                const selectedTraits = _.uniq(_.flatten(selectedRows.map(rowIndex => {
                    const row = attributeTable[rowIndex]
                    const attributeNode = _.isArray(row) ? row.find(p => p.type === "attribute" && p.tag === attribute_tag) : undefined
                    return _.isArray(attributeNode?.children) ? attributeNode.children.filter(c => c.type === "trait").map(c => c.tag) : []
                })))
                // traits selected under this attribute in the other rows, with their full subtree
                // (incl. child attribute values) - shown as "Used in other rows" entries like "EtBr (20 µM, 15 h)"
                const usedTraits = _.uniqBy(_.flatten(
                    _.range(attributeTable.length)
                        .filter(rowIndex => !selectedRows.includes(rowIndex))
                        .map(rowIndex => {
                            const row = attributeTable[rowIndex]
                            const attributeNode = _.isArray(row) ? row.find(p => p.type === "attribute" && p.tag === attribute_tag) : undefined
                            return collectUsedTraitSubtrees(attributeNode?.children)
                        })
                ), u => u.signature)
                // input fields available under this attribute in the selected rows (for clipboard paste)
                const pasteSourceRow = attributeTable[selectedRows[0]]
                const inputFields = collectInputFields(pasteSourceRow, attribute_tag)
                return (
                    <AttributeContextMenuSearch
                        {...{
                            attribute_tag,
                            selectedTraits,
                            usedTraits,
                            onSubtreeSelection: onSampleSubtreeSelection,
                            onSampleTraitSelection,
                            rowIdces: selectedRows,
                            clearAttributeTableByRowIndex,
                            repeatSelection,
                            copiedRows,
                            onPaste: onPasteRowsInAttribute,
                            onCopy: () => setCopiedRows(selectedRows),
                            onPasteValues: onPasteValuesInAttribute,
                            blankRows,
                            onSelectBlankRows,
                            inputFields
                        }}
                    />
                )
            }
        }
    }, [
        attributeTable,
        clearAttributeTableByRowIndex,
        clearGenotypeColumn,
        copiedRows,
        genotypes,
        getBlankRowsForColumn,
        handleGenotypeSelection,
        isGroupingAttributeDefined,
        numberReplicates,
        onPasteRowsInAttribute,
        onPasteRowsInGenotype,
        onPasteReplicates,
        onRepeatRowsInGenotype,
        onPasteValuesInAttribute,
        onReplicateChange,
        onSampleSubtreeSelection,
        onSampleTraitSelection,
        repeatSelection,
        sampleNames.length,
        selectedRows,
    ])

    /**
     * @description Handles the genotype representation.
     * @param {Number} rowIndex 
     * @param {Number} columnIndex 
     * @returns 
     */
    const renderGenotype = useCallback((rowIndex, columnIndex) => {
        const cellKey = `${rowIndex}-${columnIndex}-genotype`
        if (!_.isArray(genotypes) || genotypes[rowIndex] === undefined) return <Cell key={cellKey}></Cell>
        const selected_genotype_tags = genotypes[rowIndex]
        if (!_.isArray(selected_genotype_tags)) return null
        return <Cell key={cellKey}><div className="flex flex--wrap center-items">
                {selected_genotype_tags.map(genotype_tag => {
            return <div key={`${rowIndex}-${columnIndex}-${genotype_tag}`} className="margin--little">
                <Tag 
                    minimal={true} onRemove={() => handleGenotypeSelection([rowIndex], genotype_tag)}>
                 <GenotypeText tag={genotype_tag} />
            </Tag></div>
        })}</div>
        </Cell>
    }, [genotypes, handleGenotypeSelection])

    const renderCell = useCallback((rowIndex, columnIndex) => {

        const cellKey = `${rowIndex}-${columnIndex}`
        const [attributeDefined, attribute_tag] = isGroupingAttributeDefined(columnIndex)

        if (columnIndex >= 3 && isColumnHidden(columnIndex)) return <Cell key={cellKey}></Cell>

        if (columnIndex === 0) {
            return <Cell key={cellKey}>
                {sampleNames.length === 0? "Adjust sample number" : sampleNames[rowIndex]}
            </Cell>
        }

        if (columnIndex === 1) {
            return <Cell key={cellKey}>
                {replicates[rowIndex]}
            </Cell>
        }

        if (rowIndex >= sampleNames.length) return <Cell key={cellKey}></Cell>

        

        if (!attributeDefined || attributeTable.length <= rowIndex) return <Cell key={cellKey}></Cell>
        const referenceID = referenceIDs[rowIndex]
        let cellData = getSelectionByPath([{ "type": "attribute", tag: attribute_tag, "id": referenceID }], rowIndex, false)
        if (!_.isArray(cellData)) return <Cell key={cellKey}></Cell>
        return <Cell key={cellKey} style={{ width: "100%", padding: 0 }}>
            <div
                className="flex cellContentInner">
                {cellData.map(child => {
                    return <div
                        key={`${rowIndex}-${columnIndex}-${child.tag}-${referenceID}`}
                        className="padding--little">
                        <TraitWithValueInput 
                            rowIndex={rowIndex}
                            attribute_tag={attribute_tag}
                            getSelectionByPath = {getSelectionByPath}
                            trait_tag={child.tag}
                            submission_tag={submission_tag}
                            sel={selectedRows}
                            onChildrenSelection={onSampleTraitSelection}
                            checkAttributeRequiredTraits={checkAttributeRequiredTraits}
                            referenceID={referenceID}
                            onRemove={onTagRemove}
                            selected_proteome_tags = {selected_proteome_tags}/>
                    </div>})}
            </div>
        </Cell>
    }, [
        attributeTable.length,
        checkAttributeRequiredTraits,
        getSelectionByPath,
        isColumnHidden,
        isGroupingAttributeDefined,
        onSampleTraitSelection,
        onTagRemove,
        referenceIDs,
        replicates,
        sampleNames,
        selectedRows,
        selected_proteome_tags,
        submission_tag,
    ])




    /**
     * @description Renders the attribute header menu allowing the user to select the attribute.
     * @param {Number} columnIndex 
     * @returns 
     */
    const renderAttributeHeaderMenu = useCallback((columnIndex) => {
        const [attributeDefined, attribute_tag] = isGroupingAttributeDefined(columnIndex)
        const missingSamples = attributeDefined?attributeTable.filter(rowData => _.isArray(rowData[attribute_tag])?rowData[attribute_tag].length === 0:true).length:attributeTable.length
        const allSamplesDefined = missingSamples === 0
        const sampleAttrIndex = getSampleAttrIndex(columnIndex)
        const hidden = isColumnHidden(columnIndex)
        return (
            <Menu small={true}>
                <MenuItem text={<AttributeMenuLabel attribute_tag={attributeDefined ? attribute_tag : undefined} />} disabled={true} />
                <MenuDivider />
                <MenuItem text={allSamplesDefined ? "Attribute values defined." : `Traits missing for ${missingSamples} samples.`} intent={allSamplesDefined?"primary":"danger"}/>
                <MenuDivider />
                <MenuItem text="Clear" icon="clean" onClick={() => clearColumnByAttributeTag(attribute_tag)} disabled={!attributeDefined} />
                <MenuItem text="Delete" icon="cross" onClick={() => removeSampleAttrByIndex(sampleAttrIndex)} />
                <MenuDivider />
                <MenuItem text={hidden ? "Unhide column" : "Hide column"} icon={hidden ? "eye-open" : "eye-off"} onClick={() => toggleColumnHidden(columnIndex)} />
            </Menu>)
    }, [attributeTable, clearColumnByAttributeTag, isColumnHidden, isGroupingAttributeDefined, removeSampleAttrByIndex, toggleColumnHidden])

    const renderAttributeHeader = useCallback((columnIndex) => {
        const sampleAttrIndex = getSampleAttrIndex(columnIndex)
        const attribute_tag = groupings[sampleAttrIndex] 
        const hidden = isColumnHidden(columnIndex)
        return (
            <ColumnHeaderCell style={{ minHeight: "3rem" }}
                isColumnSelected={false}
            >
                    {hidden ?
                        <div className="margin--little" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <Popover content={renderAttributeHeaderMenu(columnIndex)} position="bottom-right" minimal>
                                <Button icon="more" minimal small />
                            </Popover>
                        </div> :
                        <div className="margin--little attributeSelectionHeaderInner"
                            style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <AttributeSelectionHeader
                                {...{
                                    selected_attribute_tag : attribute_tag,
                                    sampleAttrIndex,
                                    onSampleAttributeSelect,
                                    columnIndex,
                                    disabled : sampleNames.length === 0,
                                    emptyText : sampleNames.length === 0 ? "Select number of samples first" : "",
                                    exclude_tags: usedAttributeTags,
                                }} />
                            <Popover content={renderAttributeHeaderMenu(columnIndex)} position="bottom-right" minimal>
                                <Button icon="more" minimal small />
                            </Popover>
                        </div>}
            </ColumnHeaderCell>)
    }, [groupings, isColumnHidden, onSampleAttributeSelect, renderAttributeHeaderMenu, sampleNames.length, usedAttributeTags])

   

    const renderGenotypeHeader = useCallback(() => (
        <ColumnHeaderCell>
            <div className="genotypeHeaderContainer">
                <h4 className="margin--none-reset">Genotype</h4>
    
                <Button
                    icon="plus"
                    onClick={() => setIsGenotypeDialogOpen(true)}
                />
            </div>
        </ColumnHeaderCell>
    ), [])

    const renderDefaultHeader = useCallback((headerName, menuRenderer) => {

        return <ColumnHeaderCell menuRenderer={menuRenderer}>
            <div className="defaultHeaderContainer">
                <h4 className="defaultHeaderTitle">{headerName}</h4></div>
        </ColumnHeaderCell>
    }, [])

    const selectedRegionTransform = useCallback((e) => {
        //cell selection to full row selection transformation
        if (!_.has(e, "rows")) return { rows: [], cols: [] } //prevents selection of table if column header is selected.
        return {
            rows: e.rows
        }
    }, [])


    const replicateHeader = useCallback(
    () => renderDefaultHeader("Replicates"),
    [renderDefaultHeader]
    );
    const sampleRunHeader = useCallback(
    () => renderDefaultHeader("Sample Run"),
    [renderDefaultHeader]
);
    

    const minColumnWidth = useMemo(
        () => Math.min(...columnWidths),
        [columnWidths]
    )

    // controlled selection: the table renders exactly the selectedRows state, so
    // programmatic selections (e.g. "Select all blank rows") are reflected too
    const selectedRegions = useMemo(
        () => selectedRows.map(rowIndex => ({ rows: [rowIndex, rowIndex] })),
        [selectedRows]
    )

    return (
    
        <div className="tableContainer" ref={containerRef}>
                <Table2
                    //enableColumnInteractionBar = {false}
                    enableGhostCells={true}
                    numRows={sampleNames.length}
                    cellRendererDependencies={[rerenderTableDependency, hiddenColumns, columnWidths]}
                    bodyContextMenuRenderer={renderBodyContextMenu}
                    defaultRowHeight={60}
                    rowHeights={tableRowHeights}
                    selectionModes={SelectionModes.CELLS}
                    defaultColumnWidth={300}
                    minColumnWidth={minColumnWidth}
                    columnWidths={columnWidths}
                    onColumnWidthChanged={handleColumnWidthChanged}
                    selectedRegions={selectedRegions}
                    onSelection={handleSelection}
                    selectedRegionTransform={selectedRegionTransform}>
                    <Column
                        cellRenderer={renderCell}
                        columnHeaderCellRenderer={sampleRunHeader} />
                    <Column
                        cellRenderer={renderCell}
                        columnHeaderCellRenderer={replicateHeader} />
                    <Column
                        cellRenderer={renderGenotype}
                        columnHeaderCellRenderer={renderGenotypeHeader}
                    />
                    {groupings.map((groupInfo,groupIdx) =>
                        <Column key={`${groupInfo.text}-${groupIdx}`} columnHeaderCellRenderer={renderAttributeHeader} cellRenderer={renderCell} />)}
                    
                    <Column columnHeaderCellRenderer={() =>
                            <ColumnHeaderCell><div className=" margin--little">
                                <Button icon="plus" onClick={addSampleAttr} /></div>
                        </ColumnHeaderCell>} />
            </Table2>
            <AddGenotypeDialog
                isOpen={isGenotypeDialogOpen}
                onClose={(genotype_tag) => {
                
                    if (genotype_tag && selectedSampleTags.length > 0) {
                
                        mutate(
                            { sample_tags : selectedSampleTags, genotype_tag },
                            {
                                onSuccess: () => handleGenotypeSelection(selectedRows, genotype_tag)
                            }
                        )
                    }
                
                    setIsGenotypeDialogOpen(false)
                }}
                
                selectedRows={selectedRows}
                submission_tag={submission_tag}
            />
        </div>
    )
}


export default SamplesAttributes