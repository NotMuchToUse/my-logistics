import axiosClient from "@/core/api/axiosClient";
import type { ApiPaginationResponse, ApiSuccessResponse } from "@/types/api.types";
import type {
  DemoAuditLog,
  DemoAuditLogQuery,
  DemoErrorLog,
  DemoErrorLogQuery,
  DemoErrorSeverity,
  DemoPaginatedResult,
  DemoSanitizedJson,
  DemoServiceResult,
  DemoSetting,
  DemoSettingUpdate,
  DemoSettingsQuery,
} from "../types/system-logs-settings.types";

function ok<T>(data: T): DemoServiceResult<T> {
  return { status: "success", data };
}

function toSanitizedJson(input: unknown): DemoSanitizedJson {
  if (
    input &&
    typeof input === "object" &&
    "kind" in input &&
    ["scalar", "array", "object", "redacted"].includes(String((input as { kind: unknown }).kind))
  ) {
    return input as DemoSanitizedJson;
  }

  let parsed = input;
  if (typeof input === "string") {
    const trimmed = input.trim();
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        parsed = input;
      }
    }
  }

  if (parsed === null || parsed === undefined || typeof parsed === "string" || typeof parsed === "number" || typeof parsed === "boolean") {
    return { kind: "scalar", value: parsed ?? null };
  }

  if (Array.isArray(parsed)) {
    return { kind: "array", items: parsed.map(toSanitizedJson) };
  }

  const entries: Record<string, DemoSanitizedJson> = {};
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    entries[k] = toSanitizedJson(v);
  }
  return { kind: "object", entries };
}

function normalizeAuditLog(raw: Record<string, unknown>): DemoAuditLog {
  const rawActor = raw.actor && typeof raw.actor === "object" ? (raw.actor as Record<string, unknown>) : null;
  const userId = rawActor?.id ?? raw.user_id ?? raw.actor_id;
  const actorLabel = rawActor?.label ?? rawActor?.full_name ?? rawActor?.name ?? raw.actor_name ?? raw.user_name;

  const rawScope = raw.scope && typeof raw.scope === "object" ? (raw.scope as Record<string, unknown>) : null;
  const scopeLabel = rawScope?.label
    ? String(rawScope.label)
    : raw.branch_id != null
      ? `Chi nhánh #${raw.branch_id}`
      : raw.warehouse_id != null
        ? `Kho #${raw.warehouse_id}`
        : "Toàn hệ thống";

  return {
    id: Number(raw.id ?? 0),
    actor:
      userId != null || actorLabel
        ? {
            id: Number(userId ?? 0),
            label: String(actorLabel ?? `Người dùng #${userId ?? 0}`),
          }
        : null,
    scope: {
      id: "demo-scope-a",
      label: scopeLabel,
    },
    action: String(raw.action ?? "UNKNOWN"),
    table_name: String(raw.table_name ?? raw.entity_type ?? "—"),
    record_id: raw.record_id != null ? Number(raw.record_id) : raw.entity_id != null ? Number(raw.entity_id) : null,
    old_values: toSanitizedJson(raw.old_values ?? raw.before ?? null),
    new_values: toSanitizedJson(raw.new_values ?? raw.after ?? null),
    created_at: String(raw.created_at ?? new Date().toISOString()),
  };
}

function normalizeErrorLevel(level: unknown): DemoErrorSeverity {
  const normalized = String(level ?? "error").toLowerCase();
  if (normalized === "critical" || normalized === "fatal" || normalized === "emergency" || normalized === "alert") {
    return "critical";
  }
  if (normalized === "warning" || normalized === "warn") {
    return "warning";
  }
  return "error";
}

function normalizeErrorLog(raw: Record<string, unknown>): DemoErrorLog {
  return {
    ...raw,
    id: Number(raw.id ?? 0),
    level: normalizeErrorLevel(raw.level ?? raw.severity),
    error_code: String(raw.error_code ?? raw.code ?? "SYSTEM_ERROR"),
    message: String(raw.message ?? "Không có nội dung lỗi"),
    method: raw.method != null ? String(raw.method) : raw.http_method != null ? String(raw.http_method) : null,
    path: raw.path != null ? String(raw.path) : raw.request_path != null ? String(raw.request_path) : raw.url != null ? String(raw.url) : null,
    created_at: String(raw.created_at ?? new Date().toISOString()),
  };
}

function normalizeSetting(raw: Record<string, unknown>): DemoSetting {
  const base = {
    id: Number(raw.id ?? 0),
    key: String(raw.key ?? raw.setting_key ?? ""),
    group: String(raw.group ?? raw.setting_group ?? "general"),
    description: raw.description != null ? String(raw.description) : null,
    editable: Boolean(raw.editable ?? raw.is_editable ?? true),
    updated_at: raw.updated_at != null ? String(raw.updated_at) : null,
  };

  const declaredType = String(raw.value_type ?? raw.type ?? "").toLowerCase();
  const rawVal = raw.value ?? raw.setting_value ?? "";

  if (declaredType === "boolean" || typeof rawVal === "boolean") {
    const boolVal = typeof rawVal === "boolean" ? rawVal : rawVal === "1" || String(rawVal).toLowerCase() === "true";
    return { ...base, value_type: "boolean", value: boolVal };
  }

  if (declaredType === "number" || typeof rawVal === "number") {
    return { ...base, value_type: "number", value: Number(rawVal ?? 0) };
  }

  return { ...base, value_type: "string", value: rawVal == null ? "" : String(rawVal) };
}

export function createSystemLogsSettingsApi() {
  return {
    async listAuditLogs(query: DemoAuditLogQuery): Promise<DemoServiceResult<DemoPaginatedResult<DemoAuditLog>>> {
      const response = await axiosClient.get<ApiPaginationResponse<Record<string, unknown>>>("/api/v1/monitoring/audit-logs", { params: query });
      return ok({
        items: (response.data.data ?? []).map(normalizeAuditLog),
        pagination: response.data.meta.pagination,
      });
    },
    async getAuditLogDetail(id: number): Promise<DemoServiceResult<DemoAuditLog>> {
      const response = await axiosClient.get<ApiSuccessResponse<Record<string, unknown>>>(`/api/v1/monitoring/audit-logs/${id}`);
      return ok(normalizeAuditLog(response.data.data ?? {}));
    },
    async listErrorLogs(query: DemoErrorLogQuery): Promise<DemoServiceResult<DemoPaginatedResult<DemoErrorLog>>> {
      const response = await axiosClient.get<ApiPaginationResponse<Record<string, unknown>>>("/api/v1/monitoring/system-error-logs", { params: query });
      return ok({
        items: (response.data.data ?? []).map(normalizeErrorLog),
        pagination: response.data.meta.pagination,
      });
    },
    async getErrorLogDetail(id: number): Promise<DemoServiceResult<DemoErrorLog>> {
      const response = await axiosClient.get<ApiSuccessResponse<Record<string, unknown>>>(`/api/v1/monitoring/system-error-logs/${id}`);
      return ok(normalizeErrorLog(response.data.data ?? {}));
    },
    async listSettings(query: DemoSettingsQuery): Promise<DemoServiceResult<readonly DemoSetting[]>> {
      const response = await axiosClient.get<ApiSuccessResponse<Record<string, unknown>[] | { items: Record<string, unknown>[] }>>("/api/v1/system/settings", { params: query });
      const payload = response.data.data;
      const rawItems = Array.isArray(payload) ? payload : (payload?.items ?? []);
      return ok(rawItems.map(normalizeSetting));
    },
    async updateSetting(update: DemoSettingUpdate): Promise<DemoServiceResult<DemoSetting>> {
      const response = await axiosClient.put<ApiSuccessResponse<Record<string, unknown>[] | { items: Record<string, unknown>[] }>>("/api/v1/system/settings", { settings: [update] });
      const payload = response.data.data;
      const rawItems = Array.isArray(payload) ? payload : (payload?.items ?? []);
      const items = rawItems.map(normalizeSetting);
      const setting = items.find((item) => item.key === update.key);
      return setting ? ok(setting) : { status: "validation", errors: { key: ["Cấu hình đã cập nhật nhưng không tìm thấy trong phản hồi."] } };
    },
  };
}

export type SystemLogsSettingsApi = ReturnType<typeof createSystemLogsSettingsApi>;