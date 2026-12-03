import { Button, FormGroup, InputGroup, TextArea, Intent } from "@blueprintjs/core";
import { getRandomID } from "../../../../services/random"
import _ from "lodash"

const AMINO_ACID_PATTERN = /^[ACDEFGHIKLMNPQRSTVWY\s]+$/
export const normalizeSequence = (sequence) => _.isString(sequence) ? sequence.replace(/\s+/g, "").toUpperCase() : ""

export const isValidSequence = (sequence) => {
    const normalized = normalizeSequence(sequence)
    return _.isString(normalized) && normalized.length >= 5 && AMINO_ACID_PATTERN.test(normalized)
}

function Sequence({ index, name = "", sequence = "", removeSequence, onChange }) {
    const sequenceError = _.isString(sequence) && sequence.trim().length > 0 && !isValidSequence(sequence)
    return (
        <div className="bg--lightgrey padding--medium div--round margin-top--little" style={{ maxWidth: "40vw" }}>
            <FormGroup inline={false} label="Name (optional)">
                <InputGroup placeholder="e.g. transgene GFP"
                    value={name}
                    onValueChange={(valueString) => onChange(index, { name: valueString, sequence })} />
            </FormGroup>
            <FormGroup inline={false} helperText={sequenceError ? "Only amino acid characters are allowed." : "Paste the amino acid sequence (single letter code)."}
                intent={sequenceError ? Intent.DANGER : Intent.NONE}>
                <TextArea
                    style={{ width: "100%" }}
                    rows={5}
                    growVertically={true}
                    large={true}
                    placeholder="MVKQVA..."
                    value={sequence}
                    onChange={(event) => onChange(index, { name, sequence: event.target.value })} />
            </FormGroup>
            <Button icon="minus" small={true} intent="danger" onClick={() => removeSequence(index)} />
        </div>
    )
}

export function SequencesTab({ submission, setSubmission }) {

    const addSequence = () => {
        setSubmission(prevValues => {
            const sequences = _.isArray(prevValues.sequences) ? prevValues.sequences : []
            return { ...prevValues, sequences: [...sequences, { id: getRandomID(5), name: "", sequence: "" }] }
        })
    }

    const removeSequenceByIndex = (sequenceIdx) => {
        setSubmission(prevValues => {
            const sequences = _.isArray(prevValues.sequences) ? prevValues.sequences : []
            return { ...prevValues, sequences: sequences.filter((seq, idx) => idx !== sequenceIdx) }
        })
    }

    const handleSequenceChange = (sequenceIdx, updatedProps) => {
        setSubmission(prevValues => {
            const sequences = _.cloneDeep(_.isArray(prevValues.sequences) ? prevValues.sequences : [])
            sequences[sequenceIdx] = { ...sequences[sequenceIdx], ...updatedProps }
            return { ...prevValues, sequences }
        })
    }

    const sequences = _.isArray(submission.sequences) ? submission.sequences : []

    return <div>
        <h3>Sequences</h3>
        <p>Add sequences that are not part of the proteome, for example a transgene without a UniProt entry.
            Only amino acid characters (single letter code) are allowed. The same sequence is only stored once.</p>
        {sequences.map((sequenceProps, sequenceIdx) => {
            return <Sequence key={`submission-sequence-${sequenceProps.id ?? sequenceIdx}`}
                index={sequenceIdx}
                {...sequenceProps}
                removeSequence={removeSequenceByIndex}
                onChange={handleSequenceChange} />
        })}
        <Button icon="plus" small={true} intent="primary" onClick={addSequence} />
    </div>
}
