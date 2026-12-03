import { useOutletContext } from "react-router";
import _ from "lodash"

import { QuickAccessBar } from "./Topbar";
import { ResearchAim } from "./Researchaim";
import { StateIndicator } from "../../core/base/states/SubmssionState";
import { AuthorList } from "../../core/authors/AuthorList";
import { Metatexts } from "../../core/metatext/SubmissionMetatext";
import { SubmissionTitle } from "../../submission/view/SubmissionTitle";
import { SubmissionTag } from "../../submission/view/SubmissionTag";
import { SubmissionViews } from "../../submission/view/SubmissionViews";
import { SubmissionProteinGroupCount } from "../../submission/view/SubmissionProteinGroupCount";

import { SubmissionSampleCount } from "../../submission/view/SubmissionSampleCount";
import { SubmissionPrecursorCount } from "../../submission/view/SubmissionPrecursorCount";
import { SampleCountOutlierWarning } from "./SampleCountOutlierWarning";
import { SubmissionCommentCount } from "@/comps/submission/comments";
import { SubmissionConditionApplicationView } from "./SubmissionConditionApplicationView";
import { SubmissionDate } from "../../submission/view/SubmissionDate";
import { getColorPalette } from "@mitocube/viz/src/colors/palette";
import { SubmissionGenotypesView } from "@/comps/core/base/genotype/SubmissionGenotypesView";
import { api } from "@/api";
import { ResearchGroupTextByUser } from "@/comps/admin/researchgroup/ResearchGroupText";
import { SubmissionProtocolsView } from "./SubmissionProtocolView";
import { SubmissionViewScore } from "@/comps/submission/view/SubmissionViewScore";
import { ExportMarkdownButton } from "./ExportMarkdown";
import { DownloadArchiveButton } from "./DownloadArchiveButton";
import { ConsortiumShares } from "@/comps/submission/view/ConsortiumShares";
import { ConsortiumShareStatus } from "@/comps/submission/view/ConsortiumShareStatus";
import { SimilarSubmissions } from "./SimilarSubmissions";
import { DepositionStatus } from "@/comps/submission/view/DepositionStatus";
import { SubmissionModuleStatus } from "@/comps/submission/view/SubmissionModuleStatus";
import { SubmissionSampleLocations } from "@/comps/submission/view/SubmissionSampleLocations";
import { SubmissionModuleFlow } from "@/comps/submission/view/SubmissionModuleFlow";
import { overviewBoxStyle } from "./overviewBoxStyle";
import { SubmissionLink } from "@/comps/core/links/Submission";

/**
 * @description Shows the submission this submission is linked to (e.g. a repeated experiment), if any.
 * @param {Object} props
 * @param {String} props.submission_tag The submission tag
 * @returns {JSX.Element|null}
 */
function LinkedSubmission({ submission_tag }) {
    const { data: linked_tag } = api.submissions.links.useGetLinkedSubmission(
        { tag: submission_tag },
        { enabled: _.isString(submission_tag) && submission_tag.length > 0, staleTime: 60000 }
    )
    if (!_.isString(linked_tag) || linked_tag.length === 0) return null
    return <div className="margin-top--little">
        <strong>Linked submission (e.g. repeated experiment): </strong>
        <SubmissionLink tag={linked_tag} />
    </div>
}
/**
 * @description React element to give an overview about a Dataset/Submission. 
 * @param {Object} props  
 * @returns 
 */
function SubmissionOverview({ user_tag }) {

    const { submission_tag, authenticationStatus } = useOutletContext()   
    const { data: users, isLoading, isFetching } = api.submissions.users.useGetSubmissionUsers({ tag: submission_tag })
    const { data: hasGenotype } = api.submissions.core.useGetSubmissionHasGenotype({tag : submission_tag}, { enabled: _.isString(submission_tag), defaultValue : false, staleTime: 0})
    const fontColors = getColorPalette(5)
    return (
        <div style={{ overflowY: "scroll", height: "94vh", padding: "1rem" }} className="flex flex-column">
            <div className="flex justify-end align-center margin-right--little">
                <ExportMarkdownButton {...{ submission_tag }}/>
                <DownloadArchiveButton {...{ submission_tag, userRole: authenticationStatus?.role }}/>
                <QuickAccessBar submission_tag={submission_tag} userRole={authenticationStatus?.role} user_tag={user_tag} />
            </div>

             <div id="top" className="flex flex-column center-items">
                <div className="margin-top--little" style={{ maxWidth : "66vw"}}>
                    <h1><SubmissionTitle tag={submission_tag} /></h1>
                </div>

                <SubmissionDate submission_tag={submission_tag} />
                
                <div className="margin-top--little">
                    <StateIndicator submission_tag={submission_tag}/>
                </div>
                <div className="margin-top--little">
                    <ConsortiumShareStatus submission_tag={submission_tag}/>
                </div>
                
                <AuthorList {...{
                    submission_tag,
                    emailSubject : `Related to submission ${submission_tag}`,
                    user_tag,
                    userRole: authenticationStatus?.role
                }} />

                <ResearchGroupTextByUser user_tags={users} />
                
                <div className="margin-top--little" style={{ maxWidth : "max(60vw,500px)"}}>
                {/* <MultipleMetrices metrices={datasetMetrices} /> */}
               
                <ResearchAim submission_tag={submission_tag} user_tag={user_tag} userRole={authenticationStatus?.role} />
                <LinkedSubmission submission_tag={submission_tag} />
                </div>


                

            </div>
            <div
                className="flex flex-column center-items"
                style={{
                    width: "100%",
                    position: "sticky",
                    top: 0,
                    zIndex: 10,
                    background: "#fafafa",
                    paddingTop: "0.5rem",
                    paddingBottom: "0.5rem",
                }}
            >
            {/* <div className="flex align-center" style={{ width: "100%", justifyContent: "center", gap: "0.5rem" }}>
                <h2 className="margin--none-reset"><SubmissionTitle tag={submission_tag} showEdit={false} showCopyToClipboard={false} /></h2>
                <StateIndicator submission_tag={submission_tag} />
            </div> */}
            <div className="flex">
                <SubmissionTag {...{ submission_tag, fontColor: fontColors[0] }} />
                    <SubmissionViews {...{ submission_tag, fontColor: fontColors[1] }} />
                    <SubmissionViewScore {...{ submission_tag, fontColor: fontColors[4] }} />
                <SubmissionSampleCount  {...{ submission_tag, fontColor: fontColors[2] }} />
                <SubmissionProteinGroupCount {...{ submission_tag, fontColor: fontColors[3] }} />
                <SubmissionPrecursorCount {...{ submission_tag, fontColor: fontColors[4] }} />
                <SubmissionCommentCount {...{ submission_tag, fontColor: fontColors[0] }} />
                </div>
            </div>
            <div>
                <SampleCountOutlierWarning {...{ submission_tag }}/>
            </div>
            <div className="flex flex--wrap align-start" style={{ gap: "2rem", marginTop: "1rem" }}>

                {hasGenotype && _.isString(submission_tag) ? <div className="container--shadow padding--little margin-top--little" style={overviewBoxStyle}>
                    <SubmissionGenotypesView {...{ submission_tag }}/>
                </div> : null}
                <div className="container--shadow padding--little margin-top--little" style={{ ...overviewBoxStyle, display: "flex", flexDirection: "column" }}>
                    <SubmissionConditionApplicationView {...{ submission_tag }}/>
                </div>
                <div className="container--shadow padding--little margin-top--little" style={overviewBoxStyle}>
                    <SubmissionProtocolsView {...{ submission_tag }} />
                </div>
                <div className="container--shadow padding--medium margin-top--little" style={overviewBoxStyle}>
                    <h3>Similar Submissions</h3>
                    <SimilarSubmissions {...{ submission_tag, user_tag }} />
                </div>
                <SubmissionModuleStatus submission_tag={submission_tag} userRole={authenticationStatus?.role} />
                <SubmissionModuleFlow submission_tag={submission_tag} />
                <SubmissionSampleLocations submission_tag={submission_tag} />
                <DepositionStatus submission_tag={submission_tag} user_tag={user_tag} userRole={authenticationStatus?.role} />
                {/* <ConsortiumShares {...{ submission_tag }} /> */}
                {/* {_.has(metadata,"links") && metadata.links.length > 0 ? <div className="bg--lightgrey margin--medium padding--little" style={{ maxWidth: "33vw", minWidth: "20vw", maxHeight: "min(50vh,500px)", overflowY: "scroll" }}>
                    <h3>Links</h3>
                    {metadata.links.map(link => <div key={link.id}><a href={link.url} target="_blank" rel="noopener noreferrer"><strong>{titleFormat(link.comment)}</strong></a></div>)}
                </div> : null} */}
            
            </div>
            {/* <div className = "padding--medium">
                <Metatexts {...{ submission_tag, fill: false }} />
            </div> */}

        </div>
        )}

export default SubmissionOverview