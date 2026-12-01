import { addStringToArrayOrRemove } from "../../../../services/arrays/transforms"
import { UserInput } from "../../../core/input/api/UserInput"
import { ConsortiumInput } from "../../../core/input/api/ConsortiumInput"
import { Callout } from "@blueprintjs/core"

export function CollaboratorsTab({submission, setSubmission}){

    const handleCollaboratorSelection = (callbackKey, user) => {
        //save collaborations that are seleted
        setSubmission(prevValues => {
            return {
                ...prevValues,
                collaborators:  addStringToArrayOrRemove({array : prevValues.collaborators, string : user})   
            }
        })
    }

    const handleConsortiumSelection = (consortium_tag) => {
        setSubmission(prevValues => {
            return {
                ...prevValues,
                consortium_tags: consortium_tag === null ? [] : [consortium_tag]
            }
        })
    }

    return (<div>
        <h3>Contact and Collaborators</h3>
        {/* <span>Project owner: </span><span className="h0-span">{authenticationStatus.firstname} {authenticationStatus.lastname}</span> */}
            {/* <div><span>Unique identifier: </span> <span className="h0-span">{tag}</span></div> */}

        <Callout intent="primary" className="margin-bottom--little">
            <p className="font-size--small margin--none">
                <strong>Collaborators will also be informed about the state of your project.
                By default, collaborators cannot edit your submission (read-only access).</strong>
            </p>
        </Callout>
        <UserInput
            selected_users={submission.collaborators}
            onUserSelect={handleCollaboratorSelection}
            isRequired={false}
            showLabel={true}
            helperText="Add users as collaborators (read-only access)." />

        <ConsortiumInput
            selected_consortium_tags={submission.consortium_tags || []}
            onSelect={handleConsortiumSelection}
            helperText="Share your submission with the selected consortium. All members of the consortiums research groups will be able to access it. The sharing only becomes active after the head (PI) of your research group has agreed first." />
    
        
 
 
    </div>
    )
}