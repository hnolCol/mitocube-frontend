import { createApiClient } from "./apiClient";

export const apiClient = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  // Auth tokens live in HttpOnly cookies set by the backend, not in localStorage.
  getToken: () => undefined,
});