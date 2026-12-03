import { Button, Dialog, Menu, MenuDivider, MenuItem, TextArea } from "@blueprintjs/core"
import { Loading } from "../../../../../core/base/states/Loading"
import { TraitMenuItem } from "../../../../../core/input/items/AttributeValueMenu"
import TextInput from "../../../../../core/input/Text"
import { Trait } from "../../../../../core/base/traits/Trait"
import { useEffect, useState } from "react"
import _ from "lodash"

import { api } from "@/api"
import useDebounce from "../../../../../../hooks/useDebounce"

export const parseClipboardValues = (text) => {
    return text
        .split(/\r?\n/)
        .map(line => line.split(/\t|\s*,\s*/)[0].trim())
        .filter(v => v.length > 0)
}

export function AttributeContextMenuSearch({ attribute_tag,
                selectedTraits,
                usedTraits = [],
                onSubtreeSelection = () => {},
                onSampleTraitSelection,
                rowIdces = [],
                clearAttributeTableByRowIndex = undefined,
                repeatSelection,
                copiedRows = [], onPaste = () => {}, onCopy = () => {}, onPasteValues = () => {},
                inputFields = [],
                blankRows = [], onSelectBlankRows = () => {} }) {
    
    const [searchString, setQuery] = useState("")
    const [pasteField, setPasteField] = useState(null)
    const [pasteText, setPasteText] = useState("")

    const debouncedString = useDebounce(searchString,30)
    
    const { data : trait_tags, isLoading, isSuccess, isFetching } = api.traits.queryTraits.useGetTraitBySearchString({search_string : debouncedString, limit : 30, attribute_tag})

    useEffect(() => {
        const el = document.getElementById("attribute-context-input")
        if (el !== null) el.focus()
        
    }, [])

    const handlePasteFromClipboard = async (field) => {
        try {
            if (!navigator.clipboard?.readText) {
                throw new Error("Clipboard access is unavailable in this browser or context.")
            }

            const text = await navigator.clipboard.readText()
            const values = parseClipboardValues(text)

            if (values.length > 0) {
                onPasteValues(attribute_tag, field, values, rowIdces)
            }
        } catch (error) {
            console.error("Could not read the clipboard:", error)
            window.alert("Clipboard access was denied. Allow clipboard access and try again.")
        }
    }

    return (
        <div onContextMenu={e => e.preventDefault()}>
            <Menu style={{ zIndex: 10, maxWidth : "min(35rem, 80vw)" }} onWheelCapture={e => e.stopPropagation()}>
                <TextInput
                    small
                    id="attribute-context-input"
                    value={searchString}
                    callbackKey={"a"}
                    placeholder="Search trait..."
                    onChange={(key, value, type) => setQuery(value)}
                />

                <Menu style={{ overflowY: "scroll", maxHeight: "40vh" }} onWheelCapture={e => e.stopPropagation()}>
                    {isLoading || isFetching ? <Loading /> : trait_tags.map((trait_tag, index) => {
                        const indexInSelection = _.findIndex(selectedTraits, ['tag', trait_tag])
                        return <div key={`${index}-${trait_tag}-${indexInSelection}`}>
                            <TraitMenuItem
                                tag={trait_tag}
                                attribute_tag={attribute_tag}
                                selected={_.includes(selectedTraits, trait_tag)}
                                onClick={(p) => onSampleTraitSelection(p, rowIdces)} />
                        </div>
                    })}
                </Menu>
                <MenuDivider />
                <MenuItem
                    icon="history"
                    disabled={usedTraits.length === 0}
                    text={`Used in other rows (${usedTraits.length})`}>
                    {usedTraits.map(usedTrait => (
                        <TraitMenuItem
                            key={usedTrait.signature}
                            tag={usedTrait.trait_tag}
                            attribute_tag={attribute_tag}
                            selected={_.includes(selectedTraits, usedTrait.trait_tag)}
                            textSuffix={usedTrait.branches.length > 0
                                ? <span className="menu_item_description"> ({usedTrait.branches.map((branch, branchIdx) => (
                                    <span key={`${branch.attribute_tag}-${branch.trait_tag}-${branchIdx}`}>
                                        {(branch.path ?? [{ trait_tag: branch.trait_tag, value: branch.value }]).map((pathNode, pathIdx, pathNodes) => (
                                            <span key={`${pathNode.trait_tag}-${pathIdx}`}>
                                                {`${pathNode.value ?? ""} `}<Trait trait_tag={pathNode.trait_tag} />
                                                {pathIdx < pathNodes.length - 1 ? " → " : ""}
                                            </span>
                                        ))}
                                        {branchIdx < usedTrait.branches.length - 1 ? ", " : ""}
                                    </span>
                                ))})</span>
                                : null}
                            onClick={() => onSubtreeSelection(attribute_tag, usedTrait.subtree, rowIdces)} />
                    ))}
                </MenuItem>
                <MenuItem text={`Repeat Selection (${rowIdces.length} rows)`} icon="clean" onClick={() => repeatSelection(rowIdces, attribute_tag)} />
                <MenuItem text={`Select all blank rows (${blankRows.length} row(s))`} icon="select" disabled={blankRows.length === 0} onClick={onSelectBlankRows} />
                {inputFields.length === 1
                    ? <MenuItem
                        icon="clipboard"
                        text={<span>Paste values from clipboard (<Trait trait_tag={inputFields[0].trait_tag} />)</span>}
                        onClick={() => handlePasteFromClipboard(inputFields[0])} />
                    : inputFields.length > 1 ? <MenuItem
                        icon="clipboard"
                        text={<span>Paste values from clipboard <span className="font-size--smallest">(<Trait trait_tag={inputFields[0].trait_tag} />{inputFields.length > 1 ? ` and ${inputFields.length - 1} more` : ""})</span></span>}>
                        {inputFields.map(field =>
                                <MenuItem
                                    key={`${field.attribute_tag}-${field.trait_tag}`}
                                    icon="clipboard"
                                    text={<span><Trait trait_tag={field.trait_tag} /></span>}
                                    onClick={() => handlePasteFromClipboard(field)} />)}
                    </MenuItem>
                    : null}
                <MenuItem
                    text={`Clear Selection (${rowIdces.length} row(s))`}
                    icon="clean"
                    onClick={() => clearAttributeTableByRowIndex?.(rowIdces, attribute_tag)}
                />
                <MenuItem text={`Copy selected rows (${rowIdces.length} row(s))`} icon="clipboard" onClick={() => onCopy(attribute_tag, rowIdces)} />

                {copiedRows.length > 0 && <MenuItem text={`Paste copied values to selection (${rowIdces.length} row(s))`} icon="th-derived" onClick={() => onPaste(attribute_tag, copiedRows, rowIdces)} />}
            </Menu>
            <Dialog isOpen={pasteField !== null} onClose={() => setPasteField(null)} title="Paste values">
                <div style={{ padding: 20 }}>
                    <p>Paste values here:</p>
                    <TextArea autoFocus fill rows={10} value={pasteText} onChange={e => setPasteText(e.target.value)} onContextMenu={e => e.stopPropagation()} />
                    <Button intent="primary" text="Paste" onClick={() => {
                        const values = parseClipboardValues(pasteText)
                        if (values.length > 0) onPasteValues(attribute_tag, pasteField, values, rowIdces)
                        setPasteField(null)
                    }} />
                </div>
            </Dialog>
            </div>
    )
}
