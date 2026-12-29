import hooks from "@mitocube/api-hooks";
import { apiClient } from "./client";

export const performanceRunsAPI = hooks.performance.runs.createPerformanceRunsAPI(apiClient);
export const qcStandardsAPI = hooks.performance.standards.createQCStandardsAPI(apiClient);
