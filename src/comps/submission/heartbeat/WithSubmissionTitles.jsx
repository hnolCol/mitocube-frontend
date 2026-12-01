import { useMemo } from "react";
import _ from "lodash";
import { useQueries } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { PrefetchError } from "@/comps/core/prefetch/Prefetch";

/**
 * WithSubmissionTitles - Prefetch component for submission titles.
 *
 * Fetches the titles of the given submission tags on demand via
 * GET /submissions/{tag}/title, using the same query key as the
 * useGetSubmissionTitle hook of @mitocube/api-hooks so the results are
 * shared with every other component fetching submission titles.
 *
 * @param {Object} props
 * @param {React.Component} props.Component - The component to render with the titles
 * @param {String[]} props.submission_tags - The submission tags to prefetch titles for
 * @param {Object} props - All other props are passed through to the Component
 * @returns {JSX.Element}
 *
 * The child component receives:
 * - submissionTitleMap: Map of submission tag to title (only successfully fetched titles)
 * - areTitlesReady: boolean, true when all title queries settled
 */
function WithSubmissionTitles({ Component, submission_tags = [], ...rest }) {
    const validTags = useMemo(
        () => submission_tags.filter((tag) => _.isString(tag) && tag.length > 0),
        [submission_tags]
    );

    const titleQueries = useQueries({
        queries: validTags.map((tag) => ({
            queryKey: ["getSubmissionTitle", tag],
            queryFn: async () => {
                const res = await apiClient.get(`/submissions/${tag}/title`);
                return res.data;
            },
            staleTime: 200000
        }))
    });

    const { submissionTitleMap, failedTags, areTitlesReady } = useMemo(() => {
        const map = new Map();
        const failed = [];
        titleQueries.forEach((query, idx) => {
            if (query.isSuccess) {
                map.set(validTags[idx], query.data);
            } else if (query.isError) {
                failed.push(validTags[idx]);
            }
        });
        return {
            submissionTitleMap: map,
            failedTags: failed,
            areTitlesReady: titleQueries.every((query) => !query.isLoading && !query.isFetching)
        };
    }, [titleQueries, validTags]);

    if (failedTags.length > 0) {
        const errorQuery = titleQueries.find((query) => query.isError);
        return <PrefetchError failedTags={failedTags} error={errorQuery?.error} />;
    }

    return (
        <Component
            {...rest}
            submissionTitleMap={submissionTitleMap}
            areTitlesReady={areTitlesReady}
        />
    );
}

export { WithSubmissionTitles };
