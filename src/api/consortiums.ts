import hooks from "@mitocube/api-hooks";
import { apiClient } from "./client";

const consortiumsAPI = hooks.consortiums.createConsortiumsAPI(apiClient);

const {
    useGetMyPendingShareRequests,
    useGetMyFiledPendingShareRequests,
    useApproveConsortiumShareRequest,
    useDenyConsortiumShareRequest
} = consortiumsAPI;

export const pendingConsortiumShareRequestsAPI = {
    useGetPendingConsortiumShareRequests: (APIParams = {}, useQueryOptions = {}) => useGetMyPendingShareRequests(useQueryOptions),
    useGetMyFiledPendingConsortiumShareRequests: (APIParams = {}, useQueryOptions = {}) => useGetMyFiledPendingShareRequests(useQueryOptions),
    useApproveConsortiumShareRequest,
    useDenyConsortiumShareRequest
}

const {
    useGetPendingConsortiumMembershipRequests,
    useGetMyPendingConsortiumMembershipRequests,
    usePostConsortiumMembershipRequest,
    useApproveConsortiumMembershipRequest,
    useDenyConsortiumMembershipRequest,
    useGetUserJoinableConsortiums
} = consortiumsAPI;

export const consortiumMembershipRequestsAPI = {
    useGetPendingConsortiumMembershipRequests,
    useGetMyPendingConsortiumMembershipRequests,
    usePostConsortiumMembershipRequest,
    useApproveConsortiumMembershipRequest,
    useDenyConsortiumMembershipRequest,
    useGetUserJoinableConsortiums
}

const {
    useGetConsortiumTermsGroups,
    useAgreeConsortiumTerms,
    useRevokeConsortiumTerms,
    useGetPendingConsortiumTerms,
    useGetUserConsortiumsWithPendingTerms
} = consortiumsAPI;

export const consortiumTermsAPI = {
    useGetConsortiumTermsGroups,
    useAgreeConsortiumTerms,
    useRevokeConsortiumTerms,
    useGetPendingConsortiumTerms,
    useGetUserConsortiumsWithPendingTerms
}

export { consortiumsAPI };
