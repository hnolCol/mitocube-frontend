import axios from "axios";

export const UNAUTHORIZED_EVENT = "mitocube-unauthorized";
export const TOKEN_EXPIRED_DETAIL = "Token expired. Please login again.";

// 401 details that mean the token/session itself is no longer usable
const TOKEN_INVALID_DETAILS = [
  "Token expired. Please login again.",
  "Token not verified.",
  "Token invalid.",
  "Could not validate credentials. User not found or password incorrect."
];

// 403 details that mean the user is valid but denied everywhere (e.g. blocked)
const USER_BLOCKED_DETAILS = [
  "User is blocked and cannot login.",
  "User blocked and not allowed for login."
];

export function createApiClient({ baseURL, getToken }) {
  const instance = axios.create({
    baseURL,
    // send the HttpOnly auth cookies along with every request
    withCredentials: true,
  });
  // Attach token dynamically on every request
  instance.interceptors.request.use((config) => {
    const token = getToken?.();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  });

  // Shared in-flight refresh call so parallel 401s trigger only one refresh.
  let refreshPromise: Promise<unknown> | null = null;
  let lastRefreshFailedAt = 0;
  const REFRESH_COOLDOWN_MS = 30_000;
  const refreshSession = () => {
    if (!refreshPromise) {
      refreshPromise = instance
        .post("/auth/token/refresh")
        .catch((e) => {
          lastRefreshFailedAt = Date.now();
          throw e;
        })
        .finally(() => {
          refreshPromise = null;
        });
    }
    return refreshPromise;
  };
  // After a failed refresh (e.g. no refresh cookie because the browser
  // rejected it), don't fire another refresh for every failing request.
  const refreshOnCooldown = () => Date.now() - lastRefreshFailedAt < REFRESH_COOLDOWN_MS;

  // Optional: response handling
  instance.interceptors.response.use(
    (response) => response,
    async (error) => {
      // If a request was made with a token and the backend rejects it as
      // unauthorized (e.g. expired or invalid token), notify the app so it can
      // log the user out and forward to the login page. Permission denials
      // (403) are regular errors and handled where the request is used.
      const status = error?.response?.status;
      const detail = error?.response?.data?.detail;
      const config = error?.config;
      const isTokenRejection =
        (status === 401 && TOKEN_INVALID_DETAILS.includes(detail)) ||
        (status === 403 && USER_BLOCKED_DETAILS.includes(detail));

      // The short-lived access token is gone (once its cookie expires the browser
      // drops it, so the backend answers 401 "Not authenticated..." instead of
      // "Token expired..."): silently renew the session via the refresh-token
      // cookie and retry the original request once. Auth endpoints (/auth/...)
      // are excluded, which also covers the refresh call itself.
      if (
        status === 401 &&
        config &&
        !config.__retriedAfterRefresh &&
        !refreshOnCooldown() &&
        !(config.url || "").includes("/auth/")
      ) {
        try {
          await refreshSession();
          config.__retriedAfterRefresh = true;
          return instance.request(config);
        } catch {
          // refresh failed - fall through to the unauthorized handling below
        }
      }

      if (isTokenRejection) {
        window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { status, reason: detail } }));
      }
      // central error handling
      return Promise.reject(error);
    }
  );

  return instance;
}
