import PropTypes from "prop-types"
import APIError from "../../core/error/APIerror"
import { useState, useEffect } from "react"
import { getUniqueValuesFromArrayOfObjectsByKey } from "../../../services/arrays/groupby"
import { objectHasKey } from "../../../services/objects/checks"
import _ from "lodash"
import { Alert, Button } from "@blueprintjs/core"
import { getItemFromLocalStorage, removeItemFromLocalStorage, saveInLocalStorage} from "../../../services/localstorage"

import { getRandomID } from "../../../services/random"
import { constructSampleNames } from "../../../services/samples"

import { useNavigate } from "react-router"
import { AxiosError } from "axios"

import { SubmissionPanelStack } from "./panels/TabStack"
import { isValidSequence, normalizeSequence } from "./panels/Sequences"
import { addIDToHierarchy } from "./sample_attributes/select/SamplesAttributeWrapper"
//move to service
import { api } from "@/api"


export function ensureRandomIDArray(existingArray, requiredLength) {
    // If array doesn't exist or is not an array, create empty array
    const currentArray = Array.isArray(existingArray) ? existingArray : []
    
    // If required length is less than or equal to current length, return as is
    if (requiredLength <= currentArray.length) {
        return currentArray
    }
    
    // Calculate how many new IDs we need to add
    const newIDsNeeded = requiredLength - currentArray.length
    
    // Generate new random IDs and append to existing array
    const newIDs = Array.from({ length: newIDsNeeded }, () => getRandomID(5))
    
    return [...currentArray, ...newIDs]
}


const randomInitLinkID = getRandomID(5)
const initSubmissionState = {
            tag: "",
            numberReplicates: 0,
            sampleNumber: 0, 
            research_aim: "", 
            referenceIDs : [], // the referenceIDs of the traits selected in the submission.
            replicates : [],
            sampleNames: [],
            sampleNamesFixed: false,
            samplesAttributes : [], 
            collaborators : [],
            consortium_tags : [],
            attributeTable: [],
            metatext: {},
            extraMetaText : [],
            genotypes: [],
            sequences: [],
            links : [{id : randomInitLinkID, url : "", comment : ""}],
            linked_submission_tags : null,
            selected_traits: [], // the dataset traits,
            rerenderTableDependency: 0,
            title : ""
}
            
function InitialSubmission({
    logout,
    sampleNames = [],
    loadingFileProps,
    }   
) {
    
    const preDefinedSampleNames = sampleNames.length > 0 
    //check if submission is from an existing file...
    const redirect = useNavigate()
    const [submission, setSubmission] = useState({ ...initSubmissionState, sampleNames, attributes : {sampleNumber : sampleNames.length}})
    const [samplesReady, setSamplesReady] = useState(null)
    const [alertProps, setAlertProps] = useState({isOpen : false, children : <div></div>})
    const [loaded, setLoaded] = useState(false)

    const { mutate: postSubmission, isLoading: submissionLoading, isError: submissionFailed, error: submissionError } = api.submissions.core.usePostSubmission()
    const { data: metatext } = api.submissions.metatexts.useGetSubmissionMetatext({}) 
    const { data: submission_tag, isSuccess : submissionIDSuccess, isLoading: submissionIDLoading, error: submissionAPIError, isError: submissionIsError, refetch : refetchSubmissionID } = api.submissions.core.useGetSubmissionTag({},{enabled : false})
    const { data: submissionPermission, isSuccess : permissionIsSuccess } = api.submissions.permissions.useGetSubmissionPermissions()
    const { mutate: shareSubmissionWithConsortium } = api.consortiums.useShareSubmissionWithConsortium()
        
    useEffect(() => {
        loadSubmission()
        setLoaded(true)
    }, [])


    useEffect(() => {
        if (submissionIDSuccess && _.isString(submission_tag?.tag) && submission_tag.tag.length > 0) {
            setSubmission(prev => prev.tag ? prev : { ...prev, tag: submission_tag.tag })
        }
    }, [submissionIDSuccess, submission_tag])

    useEffect(() => {
        if (preDefinedSampleNames) {
            setSubmission(prevValues => {return {...prevValues, sampleNamesFixed : true}})
        }
    }, [preDefinedSampleNames])
    

    useEffect(() => {
     
        if (_.isObject(submission) && _.has(submission, "selected_traits") && _.isArray(submission.selected_traits) && submission.selected_traits.length > 0 && _.isString(submission.tag)) {
            const selected_traits = addIDToHierarchy(submission.selected_traits, submission.tag)
            setSubmission(prevValues => {return {...prevValues, selected_traits}})
        }
     } , [submission.tag])


    // useEffect(() => {
    //     //handle changes that effect the samples names 
    //     const sampleNumber = parseInt(submission.sampleNumber)
    //     if (!_.isNumber(sampleNumber)) return 
    //     if (!_.isString(submission.tag)) return
    //     //adjust attribute table 
    //     let attributeTable = submission.attributeTable
    //     const sampleReferenceIDs = ensureRandomIDArray(submission.referenceIDs, sampleNumber)
    //     _.forEach(_.range(attributeTable.length), idx => {
    //         if (_.isArray(attributeTable[idx]) && attributeTable[idx].length > 0) {
    //             attributeTable[idx] = attributeTable[idx].filter(attr => _.has(attr, "id") && attr.id === sampleReferenceIDs[idx])
    //         }
    //     })
    //     if (sampleNumber > attributeTable.length) {
    //         //add rows 
    //         const diff = sampleNumber - attributeTable.length
    //         _.forEach(_.range(diff), () => {
    //             attributeTable.push( [] ) //Object.fromEntries(_.map(existingAttributeTags, groupingAttributeTag => [[groupingAttributeTag],[]])))
    //         })
    //             }
    //     _.forEach(sampleReferenceIDs, (refID, idx) => {
    //         if (_.isArray(attributeTable[idx]) && attributeTable[idx].length > 0) {
    //             if (_.has(attributeTable[idx], 'id') && attributeTable[idx].id !== refID) {
    //                 attributeTable[idx] = addIDToHierarchy(attributeTable[idx], refID)
    //             }
    //         }
    //     })

    //     const constructedSampleNames = !preDefinedSampleNames ? constructSampleNames({submission_tag : submission.tag, sampleNumber : sampleNumber, referenceIDs : sampleReferenceIDs}) : sampleNames

    //     setSubmission(prevValues => {
    //         return {
    //             ...prevValues,
    //             sampleNames: constructedSampleNames,
    //             referenceIDs : sampleReferenceIDs,
    //             attributeTable,
    //             tag: prevValues.tag,
    //             rerenderTableDependency: Math.random()
    //         }
    //     })

    // }, [submission.sampleNumber, submission.tag ])
useEffect(() => {
    if (!loaded) return

    setSubmission(prev => {
        const sampleNumber = parseInt(prev.sampleNumber)
        if (!_.isFinite(sampleNumber) || !_.isString(prev.tag)) return prev

        const referenceIDs = ensureRandomIDArray(prev.referenceIDs, sampleNumber)

        // copy, don't mutate
        let attributeTable = (prev.attributeTable ?? []).map(row => _.isArray(row) ? [...row] : [])

        // keep only attributes belonging to the sample's referenceID (as in your original filter)
        attributeTable = attributeTable.map((row, idx) =>
            row.length > 0 ? row.filter(attr => _.has(attr, "id") && attr.id === referenceIDs[idx]) : row
        )

        while (attributeTable.length < sampleNumber) attributeTable.push([])

        const sampleNames = !preDefinedSampleNames
            ? constructSampleNames({ submission_tag: prev.tag, sampleNumber, referenceIDs })
            : sampleNames

        return { ...prev, sampleNames, referenceIDs, attributeTable, rerenderTableDependency: Math.random() }
    })
}, [loaded, submission.sampleNumber, submission.tag])

    const onSubmissionRequest = () => {
        // check the submisison before sending it to the API 
        // note that the API should also do its own checking. 

        let errMsgs = [] //collect error messages
        const numberSamples = submission.sampleNames.length
        const maxReplicateID = _.toInteger(submission.numberReplicates)
        const validReplicates = submission.replicates.filter((rep, idx) => _.isNumber(rep) && idx < numberSamples && rep <= maxReplicateID)
        const numberReplicates = validReplicates.length
        //filter for only "visible" sample attributes in the attribute table.
        const attributeTable = submission.attributeTable.slice(0, numberSamples).map(sampleAttributes => sampleAttributes.filter(attr => submission.samplesAttributes.includes(attr.tag)))
        
        
        if (!_.isString(submission.title) || submission.title.length < 10) {
            errMsgs.push("Title not defined or to short (<10 characters).")
        }

        if (numberSamples === 0) {
            errMsgs.push("No samples number provided.")
        }

        if (numberReplicates === 0) {
            errMsgs.push("No replicates defined for the samples.")
        }

        if (numberReplicates < numberSamples) {
            errMsgs.push("Less replicates defined than samples. Check for missing cells in the sample attribute table. Maybe you also changed the number of replicates after you defined them in the table.")
        }

        // check if sample attributes table is complete 
        const emptySampleInfo = attributeTable.map(sampleAttributes => _.some(Object.values(sampleAttributes), array => array.length == 0))
        if (_.some(emptySampleInfo)) {
            const indices = _.range(emptySampleInfo.length).filter(idx => emptySampleInfo[idx])
            errMsgs.push("Missing sample attributes for samples in rows : " + _.join(indices.map(v => v+1),", "))
        }


        //check metatext details 
        const requiredMetaText = metatext["required"]
        const minLengthMetaText = metatext["min_text_length"]
        const missingMetaText = Object.keys(requiredMetaText).filter(metatextTag => requiredMetaText[metatextTag] && !objectHasKey({ object: submission.metatext, keyName: metatextTag }) && metatext.allowed_for_state === 0)
        if (missingMetaText.length > 0) {
            errMsgs.push("Required metatext missing for: " + _.join(missingMetaText,", "))
        }
        else {
            const lengthReqMetaText = Object.keys(requiredMetaText).filter(metatextTag => _.isString(submission.metatext[metatextTag]) && submission.metatext[metatextTag].length < minLengthMetaText[metatextTag])
            if (lengthReqMetaText.length > 0) {
                errMsgs.push("Minimal length of metatext not met for: " + _.join(lengthReqMetaText, ", "))
            }
            
        }
        
        const researchAim = submission.metatext["metatext:research_aim"]
        const minResearchAimLength = _.toInteger(_.get(metatext, ["min_text_length", "metatext:research_aim"], 100))
        if (!_.isString(researchAim) || researchAim.trim().length === 0) {
            errMsgs.push("Research aim not defined. It is a required field.")
        }
        else {
            if (researchAim.length < minResearchAimLength) {
                errMsgs.push("Research aim is too short (min. " + minResearchAimLength + " characters).")
            }
        }
        
        // check if sample attributes are non-unique
        const uniqueValuesPerSampleAttribute = getUniqueValuesFromArrayOfObjectsByKey(submission.attributeTable)
        const sampleAttributesWithSingleUniqueValue = _.filter(Object.keys(uniqueValuesPerSampleAttribute), sampleAttribute => uniqueValuesPerSampleAttribute[sampleAttribute].length < 2)
        if (sampleAttributesWithSingleUniqueValue.length > 0) {
            errMsgs.push("At least one samples attribute has less than two unique values. It should therefore be defined as a dataset attribute: "+_.join(sampleAttributesWithSingleUniqueValue,", "))
        }
    
        if (errMsgs.length > 0) {
            // if there are error messages, show it to the user.
            setAlertProps({ isOpen: true, children: <div><h3>Errors</h3><ul >{errMsgs.map(err => <li key={`${err}`}>{err}</li>)}</ul></div>, intent: "danger" })
        }

        else {

            //ask if the samples are already delivered to the facility before submitting
            setAlertProps({
                isOpen: true,
                children: <div><h3>Samples ready?</h3>
                    <p>Are your samples ready and submitted to the facility?</p>
                    <div className="flex" style={{ columnGap: "0.5rem", justifyContent: "flex-end" }}>
                        <Button text="No, I will deliver my samples in the next days" onClick={() => sendSubmission(false)} />
                        <Button text="Yes, samples are submitted" intent="primary" onClick={() => sendSubmission(true)} />
                    </div>
                </div>,
                intent: "none",
                canEscapeKeyCancel: true,
                canOutsideClickCancel: true
            })
        }
    }

    /**
     * @description Sends the submission to the API. If the samples are not yet
     * delivered to the facility the submission is created in the awaiting samples state (-10),
     * otherwise in the submitted state (0).
     * @param {Boolean} samplesSubmitted - True if the samples are ready and submitted to the facility.
     */
    const sendSubmission = (samplesSubmitted) => {

        // the replicates and the visible sample attributes are recomputed here since
        // they are validated in onSubmissionRequest before the samples-ready question
        // is answered (the submission may not be sent until later)
        const numberSamples = submission.sampleNames.length
        const maxReplicateID = _.toInteger(submission.numberReplicates)
        const validReplicates = submission.replicates.filter((rep, idx) => _.isNumber(rep) && idx < numberSamples && rep <= maxReplicateID)
        const attributeTable = submission.attributeTable.slice(0, numberSamples).map(sampleAttributes => sampleAttributes.filter(attr => submission.samplesAttributes.includes(attr.tag)))

        setAlertProps({
            isOpen: true,
            children: <p>Submitting, please wait...</p>,
            intent: "none",
            canEscapeKeyCancel: false,
            canOutsideClickCancel: false
        })

            // console.log(submission.extraMetaText, submission.metatext)
        
            let submissionDetails = {} // ...submission 
            // delete rendering float

            submissionDetails = {
                tag: submission.tag,
                title: submission.title,
                research_aim: submission.metatext["metatext:research_aim"],
                collaborators: submission.collaborators.slice(),
                genotypes: submission.genotypes,
                replicates: validReplicates,
                metatext: { ...submission.metatext, ...submission.extraMetaText.reduce((acc, meta) => { acc[meta.title] = meta.text; return acc }, {}) },
                dataset_attributes: submission.selected_traits,
                samples_attributes: attributeTable.map(sampleAttributes => sampleAttributes.filter(attr => submission.samplesAttributes.includes(attr.tag))),
                sample_names: submission.sampleNames,
                links: submission.links.filter(linkProps => _.isString(linkProps.url) && linkProps.url.trim() !== ""),
                linked_submission_tags: _.isArray(submission.linked_submission_tags) && submission.linked_submission_tags.length > 0 ? submission.linked_submission_tags : [],
                samples_submitted: samplesSubmitted,
                sequences: (_.isArray(submission.sequences) ? submission.sequences : [])
                    .filter(sequenceProps => isValidSequence(sequenceProps.sequence))
                    .map(sequenceProps => ({ name: _.isString(sequenceProps.name) && sequenceProps.name.trim().length > 0 ? sequenceProps.name.trim() : null, sequence: normalizeSequence(sequenceProps.sequence) }))
            }
            

            postSubmission({ submission: submissionDetails },
                {
                    onSuccess: (data) => {
                        const consortium_tags = _.isArray(submission.consortium_tags) ? submission.consortium_tags : []
                        if (_.isString(submission.tag) && consortium_tags.length > 0) {
                            consortium_tags.forEach(consortium_tag =>
                                shareSubmissionWithConsortium({ consortium_tag, submission_tag: submission.tag }))
                        }
                        setAlertProps({
                        isOpen: true,
                        children: <div><h3>Submission Successful</h3>
                            <p>The submission was successful.
                                An email was sent to your email account and your collaborators.
                                You will be redirected to the submission overview.</p>
                        </div>,
                        intent: "success",
                        onClose: () => {
                            setAlertProps({ isOpen: false })
                            resetSubmission()
                            redirect("/submissions/view")
                        }
                    })
                    },
                    onError: (error) => {
                        setAlertProps({
                            isOpen: true,
                            children: <div><h3>Error</h3>
                                <p>There was an error in the submission.</p>
                                <p>If your token expired you will be re-direct to the login.
                                    Otherwise please contact the system administrator and/or the check the help.
                                </p>
                                <APIError error={error} />
                            </div>,
                            onConfirm: () => closeAlertAndLogout(error),
                            onClose: () => closeAlertAndLogout(error)
                        })
                    }
                })
    }

    /**
     * @description Closes the alert window and loggs the user out 
     * if the error is of status 401. 
     * @param {AxiosError} error - The potential error returned from an axios request. 
     */
    const closeAlertAndLogout = (error) => {
        // function to handle alert closing 
        setAlertProps({ isOpen: false })
        if (error.response.status === 401) {
            //logout if response is Unauthorized
            logout()
        }
       
    }

    const saveSubmission = () => {
        //save the submission to local store and inform the user
        saveInLocalStorage({itemName : "submission", itemValue : JSON.stringify(submission)})
       // saveSubmissionInLocalStorage(submission)
        setAlertProps({
            isOpen: true, children: <div><h3>Saved Submission</h3>
                <p>Submission has been saved. Please note that closing the browser will also remove the saved submission.</p>
            </div>
        })

    }

    const resetSubmission = () => {
        // deletes the submission in the local storage.
        removeItemFromLocalStorage("submission")
        refetchSubmissionID()
        setSubmission(initSubmissionState)
    }

    const loadSubmission = () => {
        const { itemFound, itemValue: stored } = getItemFromLocalStorage({ itemName: "submission", parseJson: true })
        if (itemFound && _.isObject(stored)) {
            setSubmission(prev => ({ ...prev, ...stored }))
        } else {
            setSubmission({ ...initSubmissionState, sampleNames, attributes: { sampleNumber: sampleNames.length } })
            refetchSubmissionID()
        }
    }


    
    const resetAlert = () => {
        // close the alert 
        setAlertProps(prevValues => { return { ...prevValues, isOpen: false } })
    }

    if (submissionIsError) return <APIError {...{error : submissionAPIError}} />
    if (submissionIDLoading) return <div>Loading...</div>

    return (
        <div className="flex flex-column">
            <Alert
                style={{ minWidth: "min(60vw,600px)" }}
                canEscapeKeyCancel={true}
                canOutsideClickCancel={true}
                onConfirm={resetAlert}
                onClose={resetAlert} {...alertProps} />
            
            <div
                className="flex flex-column container--scroll-y-hide-x padding--medium margin-top--little margin-right intent-padding-right--little"
                style={{ height: "100%", position: "relative" }}>
                
                    {permissionIsSuccess && submissionPermission.create ? <SubmissionPanelStack {...{
                        submission,
                        setSubmission,
                        onSubmissionRequest,
                        saveSubmission,
                        resetSubmission
                    }} /> : null}
            </div>
            
            </div>
        )
    }

    InitialSubmission.propTypes  = {
    authenticationStatus: PropTypes.object.isRequired,
    
}


export default InitialSubmission