import hooks from "@mitocube/api-hooks";
import { apiClient } from "./client";

export const notificationsAPI = hooks.notifications.createModifyNotificationEmailsAPI(apiClient);
