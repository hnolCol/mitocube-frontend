import { Menu, MenuDivider, MenuItem } from "@blueprintjs/core"
import NumericValueInput from "../../../../../core/input/Numeric"
import _ from "lodash"
import { useEffect } from "react"
import { parseClipboardValues } from "./AttributeMenu"


export function ReplicateMenu({ selectedRows, numberReplicates, onReplicateChange, onPasteReplicates, blankRows = [], onSelectBlankRows = () => {} }) {
    

    useEffect(() => {
        //ensure that the input field is focused on.
        const el = document.getElementById("numeric-replicate-input")
        if (el !== null && _.isFunction(el.focus)) el.focus()

    }, [])

    const handlePasteFromClipboard = async () => {
        try {
            if (!navigator.clipboard?.readText) {
                throw new Error("Clipboard access is unavailable in this browser or context.")
            }

            const text = await navigator.clipboard.readText()
            const values = parseClipboardValues(text)

            if (values.length === 0) {
                window.alert("The clipboard is empty.")
                return
            }

            const numbers = values.map(value => _.toNumber(value))
            if (numbers.some(number => _.isNaN(number))) {
                window.alert(`The clipboard contains non-numeric values: ${_.join(values.filter(value => _.isNaN(_.toNumber(value))), ", ")}`)
                return
            }

            onPasteReplicates(numbers, selectedRows)
        } catch (error) {
            console.error("Could not read the clipboard:", error)
            window.alert("Clipboard access was denied. Allow clipboard access and try again.")
        }
    }
    
    return <Menu>
    <MenuItem text="Replicates." disabled={true} />
        <MenuDivider />
        <MenuItem
            icon="clipboard"
            text="Paste replicates from clipboard"
            onClick={handlePasteFromClipboard} />
        <MenuItem
            icon="select"
            disabled={blankRows.length === 0}
            text={`Select all blank rows (${blankRows.length} row(s))`}
            onClick={onSelectBlankRows} />
        <MenuDivider />
    {numberReplicates === 0 ? <MenuItem text="Select the number of replicates above." /> :
        <Menu>
            <MenuItem text="Fill pattern" disabled={true} />
            <MenuItem text="1,2,3 ... 1,2,3" onClick={() => onReplicateChange(selectedRows,undefined,0)}/>
            <MenuItem text={`1,1,1 ... ${_.join([numberReplicates, numberReplicates, numberReplicates], ",")}`}
                onClick={() => onReplicateChange(selectedRows, undefined, 1)} />
            <MenuDivider />
                <NumericValueInput
                id = "numeric-replicate-input"
                placeholder={`Select replicate`}
                callbackKey={"replicate"}
                submitButton={true}
                buttonProps={{
                    intent: "primary",
                    icon: "rocket"
                    }}
                    minValue={1}
                maxValue = {_.toNumber(numberReplicates)}
                onButtonClick={(callbackKey, replicate) => onReplicateChange(selectedRows,_.toInteger(replicate),undefined)}
                />
    </Menu>}
    </Menu>
    }
