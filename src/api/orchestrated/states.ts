// src/api/orchestrated/states.ts

import { useMemo } from "react";
import _ from "lodash";
import { useQueries } from "@tanstack/react-query";
import { apiClient } from "@/api/client";

/**
 * @description Prefetches the names and colors of the given submission state tags via
 * GET /states/{tag}/name and GET /states/{tag}/color, using the same query keys as the
 * @mitocube/api-hooks state hooks so the results are shared with (and deduplicated by)
 * every other component fetching state texts.
 * @param {Number[]} state_tags The state tags to prefetch.
 * @returns {{ isReady: Boolean, nameOf: Function, colorOf: Function, names: Object, colors: Object }}
 * The resolved name and color per state tag and ready flag.
 */
export function usePrefetchStateTexts(state_tags: number[] = []) {
    const validTags = useMemo(
        () => _.uniq(state_tags.filter((tag) => _.isFinite(_.toNumber(tag))).map((tag) => _.toNumber(tag))),
        [state_tags]
    );

    const queries = useQueries({
        queries: validTags.flatMap((tag) => ([
            {
                queryKey: ["getStateName", tag],
                queryFn: async () => {
                    const res = await apiClient.get(`/states/${tag}/name`);
                    return res.data;
                },
                staleTime: Infinity
            },
            {
                queryKey: ["getStateColor", tag],
                queryFn: async () => {
                    const res = await apiClient.get(`/states/${tag}/color`);
                    return res.data;
                },
                staleTime: Infinity
            }
        ]))
    });

    return useMemo(() => {
        const names = {};
        const colors = {};
        validTags.forEach((tag, idx) => {
            names[tag] = queries[idx * 2]?.data;
            colors[tag] = queries[idx * 2 + 1]?.data;
        });
        const isReady = queries.every((q) => !q.isLoading && !q.isFetching);
        return {
            isReady,
            names,
            colors,
            nameOf: (tag) => _.get(names, tag, null),
            colorOf: (tag) => _.get(colors, tag, "#cfcfcf")
        };
    }, [queries, validTags]);
}

/**
 * @description Prefetches the names and colors of the given sample processing state
 * tags via GET /states/samples/{tag}/name and GET /states/samples/{tag}/color, using
 * the same query keys as the @mitocube/api-hooks sample state hooks so the results are
 * shared with every other component fetching sample state texts.
 * @param {Number[]} state_tags The sample processing state tags to prefetch.
 * @returns {{ isReady: Boolean, nameOf: Function, colorOf: Function, names: Object, colors: Object }}
 * The resolved name and color per state tag and ready flag.
 */
export function usePrefetchSampleStateTexts(state_tags: number[] = []) {
    const validTags = useMemo(
        () => _.uniq(state_tags.filter((tag) => _.isFinite(_.toNumber(tag))).map((tag) => _.toNumber(tag))),
        [state_tags]
    );

    const queries = useQueries({
        queries: validTags.flatMap((tag) => ([
            {
                queryKey: ["getSampleStateName", tag],
                queryFn: async () => {
                    const res = await apiClient.get(`/states/samples/${tag}/name`);
                    return res.data;
                },
                staleTime: Infinity
            },
            {
                queryKey: ["getSampleStateColor", tag],
                queryFn: async () => {
                    const res = await apiClient.get(`/states/samples/${tag}/color`);
                    return res.data;
                },
                staleTime: Infinity
            }
        ]))
    });

    return useMemo(() => {
        const names = {};
        const colors = {};
        validTags.forEach((tag, idx) => {
            names[tag] = queries[idx * 2]?.data;
            colors[tag] = queries[idx * 2 + 1]?.data;
        });
        const isReady = queries.every((q) => !q.isLoading && !q.isFetching);
        return {
            isReady,
            names,
            colors,
            nameOf: (tag) => _.get(names, tag, null),
            colorOf: (tag) => _.get(colors, tag, "#cfcfcf")
        };
    }, [queries, validTags]);
}
