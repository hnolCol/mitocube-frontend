import { useMemo } from "react";
import _ from "lodash";
import { useQueries } from "@tanstack/react-query";
import { api } from "@/api";
import { apiClient } from "@/api/client";
import { Loading } from "@/comps/core/base/states/Loading";
import { WithTagMaps } from "@/comps/core/prefetch/Prefetch";
import PrecursorsViz from "./PrecursorsViz";

/**
 * Loads precursor data for a single protein group and passes it to PrecursorsViz.
 *
 * - GET /features/precursors/protein_groups/{protein_group_tag}?submission_tag=...
 * - GET /features/{tag}/sequence for every protein of the group
 * - condition applications via WithTagMaps (for human-readable group labels)
 */
function PrecursorsLoad({ submission_tag, protein_tag }) {
    const { data: attribute_ca_tags, isSuccess: caIsSuccess } =
        api.submissions.condition_applications.useGetSubmissionSampleConditionApplications(
            { tag: submission_tag, return_unique: true },
            { enabled: _.isString(submission_tag), staleTime: Infinity }
        );

    const {
        data: precursorsData,
        isLoading: precursorsLoading,
        isError: precursorsError,
        error: precursorsErrorObj
    } = api.features.precursors.useGetPrecursorsByProteinGroup(
        { protein_group_tag: protein_tag, submission_tag, limit: undefined },
        { enabled: _.isString(submission_tag) && _.isString(protein_tag), staleTime: Infinity }
    );

    // All protein tags of the protein group (a group tag can be "P1;P2")
    const proteinTags = useMemo(
        () => (_.isString(protein_tag) ? protein_tag.split(";").filter(Boolean) : []),
        [protein_tag]
    );

    const sequenceQueries = useQueries({
        queries: proteinTags.map(tag => ({
            queryKey: ["getFeatureSequence", tag],
            queryFn: async () => {
                const res = await apiClient.get(`/features/${encodeURIComponent(tag)}/sequence`);
                return res.data;
            },
            enabled: _.isString(tag),
            staleTime: Infinity
        }))
    });

    const sequences = useMemo(() => {
        const out = [];
        sequenceQueries.forEach(q => {
            const d = q.data;
            const arr = _.isArray(d) ? d : (_.isObject(d) ? [d] : []);
            arr.forEach(s => {
                if (_.isObject(s) && _.isString(s.sequence)) out.push(s);
            });
        });
        return out;
    }, [sequenceQueries.map(q => q.data).join("|")]);

    const sequencesLoading = sequenceQueries.some(q => q.isLoading);
    const sequenceError = sequenceQueries.find(q => q.isError)?.error;

    const { ca_attribute_tags, ca_tags } = useMemo(() => {
        if (!caIsSuccess || !_.isObject(attribute_ca_tags)) return { ca_attribute_tags: [], ca_tags: [] };
        // return_unique=true gives { attribute_tag: [[ca, ...], ...] } -> flat(2) yields plain strings
        return { ca_attribute_tags: _.keys(attribute_ca_tags), ca_tags: _.values(attribute_ca_tags).flat(2).filter(_.isString) };
    }, [caIsSuccess, attribute_ca_tags]);

    if (precursorsLoading || sequencesLoading) return <Loading />;
    if (precursorsError) return <div>Error loading precursors: {precursorsErrorObj?.message}</div>;
    if (sequenceError) return <div>Error loading sequence: {sequenceError?.message}</div>;

    return (
        <WithTagMaps
            Component={PrecursorsViz}
            attribute_tags={ca_attribute_tags}
            ca_tags={ca_tags}
            protein_tags={proteinTags}
            submission_tag={submission_tag}
            precursors={_.isArray(precursorsData) ? precursorsData : []}
            sequences={sequences}
            selectedProteinTag={protein_tag}
        />
    );
}

export default PrecursorsLoad;