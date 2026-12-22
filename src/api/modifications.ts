import hooks from "@mitocube/api-hooks";
import { apiClient } from "./client";

export const modificationsModifyAPI = hooks.modifications.createModifyModificationsAPI(apiClient);
export const modificationsQueryAPI = hooks.modifications.createQueryModificationsAPI(apiClient);
