import { api } from "@/api";
import _ from "lodash";
import { SampleItem } from './SampleItem';


export function SamplesContainer({ submission_tag, updateTrigger = undefined, replicateByTag, selectable = false, selectedSampleTags = [], onToggleSelectSample = undefined, allowStateChange = false }) {
    const { data: sample_tags, } = api.submissions.samples.useGetSubmissionSampleTags({ tag: submission_tag }, { enabled: _.isString(submission_tag), staleTime : 600000});

    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'flex-start',
                height: '85vh',
                width: '100%',
                overflowY: 'scroll',
                paddingTop: '2rem',
                paddingBottom: '8rem',
            }}
        >
            <div
                className= "flex flex-column"
                style={{
                    // display: 'flex',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '24px',
                    width: '95%'
                }}
            >
                {_.isArray(sample_tags) ? sample_tags.map((sample_tag, idx) => (
                    <SampleItem key={`${sample_tag}_${idx}`} tag={sample_tag} submission_tag={submission_tag} updateTrigger={updateTrigger}
                            replicate={replicateByTag instanceof Map ? replicateByTag.get(sample_tag) : undefined}
                            selectable={selectable} selected={selectedSampleTags.includes(sample_tag)} onToggleSelect={onToggleSelectSample}
                            allowStateChange={allowStateChange} />
                )) : null}
            </div>
        </div>)
}
