import type { IsolatedDemoLifecycle } from "../utils/demoLifecycle.ts";
import { createDemoSystemLogsSettingsService } from "./system-logs-settings.mock.ts";

export type SystemLogsSettingsApi = ReturnType<typeof createDemoSystemLogsSettingsService>;

export function createSystemLogsSettingsApi(lifecycle: IsolatedDemoLifecycle): SystemLogsSettingsApi {
  if (import.meta.env.VITE_USE_MOCK === "true") {
    return createDemoSystemLogsSettingsService(lifecycle);
  }

  const unavailable = () => ({ status: "unavailable", reason: "real-mode" } as const);
  return {
    listAuditLogs: unavailable,
    getAuditLogDetail: unavailable,
    listErrorLogs: unavailable,
    getErrorLogDetail: unavailable,
    listSettings: unavailable,
    updateSetting: unavailable,
  };
}
