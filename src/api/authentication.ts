import hooks from "@mitocube/api-hooks";
import { useMutation } from "@tanstack/react-query";
import { apiClient } from "./client";


export const userLogin = hooks.authorization.login.createAuthenticationAPI(apiClient);
export const tokenAuthentication = hooks.authorization.token.createAuthenticationTokenAPI(apiClient);
export const mfaAuthentication = hooks.authorization.mfa.createAuthenticationMFAAPI(apiClient);
export const patsAPI = hooks.authorization.pats.createPATsAPI(apiClient);

// Session endpoints backed by the HttpOnly auth cookies.
async function refreshSession() {
  const res = await apiClient.post(`/auth/token/refresh`);
  return res.data;
}

async function logoutSession() {
  const res = await apiClient.post(`/auth/token/logout`);
  return res.data;
}

export const sessionAuthentication = {
  useRefreshSession: (queryOptions = {}) => useMutation({ mutationFn: refreshSession, ...queryOptions }),
  useLogoutSession: (queryOptions = {}) => useMutation({ mutationFn: logoutSession, ...queryOptions }),
};

