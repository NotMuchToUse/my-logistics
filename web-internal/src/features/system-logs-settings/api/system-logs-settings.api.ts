import axiosClient from "@/core/api/axiosClient";
import type { ApiPaginationResponse, ApiSuccessResponse } from "@/types/api.types";
import type {
  DemoAuditLog,
  DemoAuditLogQuery,
  DemoErrorLog,
  DemoErrorLogQuery,
  DemoPaginatedResult,
  DemoServiceResult,
  DemoSetting,
  DemoSettingUpdate,
  DemoSettingsQuery,
} from "../types/system-logs-settings.types";

function ok<T>(data: T): DemoServiceResult<T> {
  return { status: "success", data };
}

export function createSystemLogsSettingsApi() {
  return {
    async listAuditLogs(query: DemoAuditLogQuery): Promise<DemoServiceResult<DemoPaginatedResult<DemoAuditLog>>> {
      const response = await axiosClient.get<ApiPaginationResponse<DemoAuditLog>>("/api/v1/monitoring/audit-logs", { params: query });
      return ok({
        items: response.data.data,
        pagination: response.data.meta.pagination,
      });
    },
    async getAuditLogDetail(id: number): Promise<DemoServiceResult<DemoAuditLog>> {
      const response = await axiosClient.get<ApiSuccessResponse<DemoAuditLog>>(`/api/v1/monitoring/audit-logs/${id}`);
      return ok(response.data.data);
    },
    async listErrorLogs(query: DemoErrorLogQuery): Promise<DemoServiceResult<DemoPaginatedResult<DemoErrorLog>>> {
      const response = await axiosClient.get<ApiPaginationResponse<DemoErrorLog>>("/api/v1/monitoring/system-error-logs", { params: query });
      return ok({
        items: response.data.data,
        pagination: response.data.meta.pagination,
      });
    },
    async getErrorLogDetail(id: number): Promise<DemoServiceResult<DemoErrorLog>> {
      const response = await axiosClient.get<ApiSuccessResponse<DemoErrorLog>>(`/api/v1/monitoring/system-error-logs/${id}`);
      return ok(response.data.data);
    },
    async listSettings(query: DemoSettingsQuery): Promise<DemoServiceResult<readonly DemoSetting[]>> {
      const response = await axiosClient.get<ApiSuccessResponse<{ items: DemoSetting[] }>>("/api/v1/system/settings", { params: query });
      return ok(response.data.data.items);
    },
    async updateSetting(update: DemoSettingUpdate): Promise<DemoServiceResult<DemoSetting>> {
      const response = await axiosClient.put<ApiSuccessResponse<{ items: DemoSetting[] }>>("/api/v1/system/settings", { settings: [update] });
      const setting = response.data.data.items.find((item) => item.key === update.key);
      return setting ? ok(setting) : { status: "validation", errors: { key: ["Cấu hình đã cập nhật nhưng không tìm thấy trong phản hồi."] } };
    },
  };
}

export type SystemLogsSettingsApi = ReturnType<typeof createSystemLogsSettingsApi>;
