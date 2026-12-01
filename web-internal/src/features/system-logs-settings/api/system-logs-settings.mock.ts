import {
  createDemoSettingUpdateSchema,
  demoAuditLogQuerySchema,
  demoErrorLogQuerySchema,
  demoIdSchema,
  demoSettingUpdateSchema,
  demoSettingsQuerySchema,
  type DemoSettingPolicy,
} from "../schemas/system-logs-settings.schema.ts";
import type {
  DemoAuditLog,
  DemoErrorLog,
  DemoErrorSeverity,
  DemoJsonValue,
  DemoPaginatedResult,
  DemoPermission,
  DemoScopeId,
  DemoServiceResult,
  DemoSessionContext,
  DemoSetting,
} from "../types/system-logs-settings.types.ts";
import type { IsolatedDemoLifecycle } from "../utils/demoLifecycle.ts";
import { sanitizeDemoJson } from "../utils/redaction.ts";

type ReadyContext = Extract<DemoSessionContext, { status: "ready" }>;
type RawAuditLog = Omit<DemoAuditLog, "old_values" | "new_values"> & {
  old_values: DemoJsonValue;
  new_values: DemoJsonValue;
};
type ValidationIssue = { path: readonly PropertyKey[]; message: string };
type Failure = Exclude<DemoServiceResult<never>, { status: "success" }>;

function validation(issues: readonly ValidationIssue[]): Failure {
  const errors: Record<string, string[]> = Object.create(null);
  for (const issue of issues) {
    const key = issue.path.map(String).join(".") || "_form";
    (errors[key] ??= []).push(issue.message);
  }
  return { status: "validation", errors };
}

function notFound(field: string): Failure {
  return { status: "validation", errors: { [field]: ["Không tìm thấy dữ liệu Demo."] } };
}

function paginate<T>(items: readonly T[], page: number, perPage: number): DemoPaginatedResult<T> {
  return {
    items: items.slice((page - 1) * perPage, page * perPage),
    pagination: {
      page,
      per_page: perPage,
      total: items.length,
      total_pages: Math.ceil(items.length / perPage),
    },
  };
}

function inDateRange(createdAt: string, from?: string, to?: string): boolean {
  const date = createdAt.slice(0, 10);
  return (from === undefined || date >= from) && (to === undefined || date <= to);
}

function newestFirst(left: { created_at: string; id: number }, right: { created_at: string; id: number }): number {
  return right.created_at.localeCompare(left.created_at) || right.id - left.id;
}

function makeAuditFixtures(): RawAuditLog[] {
  const entries: Array<{
    action: string;
    table_name: string;
    old_values: DemoJsonValue;
    new_values: DemoJsonValue;
  }> = [
    { action: "CREATE", table_name: "demo_orders", old_values: null, new_values: { status: "draft", count: 1 } },
    {
      action: "UPDATE",
      table_name: "demo_orders",
      old_values: { status: "draft", removed: "old", shared: "same", nested: { count: 1 }, items: ["a", "b"], password: "fixture-placeholder" },
      new_values: { status: "approved", added: "new", shared: "same", nested: { count: 2 }, items: ["a", "c", "d"], password: "fixture-placeholder" },
    },
    { action: "DELETE", table_name: "demo_orders", old_values: { status: "cancelled" }, new_values: null },
    { action: "APPROVE", table_name: "demo_requests", old_values: { approved: false }, new_values: { approved: true } },
    { action: "LOGIN", table_name: "demo_sessions", old_values: null, new_values: { result: "demo success" } },
    { action: "UPDATE", table_name: "demo_requests", old_values: { note: null }, new_values: { note: "demo note" } },
    { action: "UPDATE", table_name: "demo_settings", old_values: { enabled: true }, new_values: { enabled: true } },
  ];
  const scopes: Array<{ id: DemoScopeId; label: string }> = [
    { id: "demo-scope-a", label: "Demo A" },
    { id: "demo-scope-b", label: "Demo B" },
  ];
  return scopes.flatMap((scope, scopeIndex) =>
    entries.map((entry, index) => ({
      id: scopeIndex * entries.length + index + 1,
      actor: { id: (index % 2) + 1, label: `Demo actor ${(index % 2) + 1}` },
      scope: { ...scope },
      action: entry.action,
      table_name: entry.table_name,
      record_id: entry.action === "LOGIN" ? null : index + 1,
      old_values: entry.old_values,
      new_values: entry.new_values,
      created_at: `2026-11-${String(index < 5 ? index + 1 : 7).padStart(2, "0")}T10:00:00.000Z`,
    })),
  );
}

function makeErrorFixtures(): DemoErrorLog[] {
  const levels: DemoErrorSeverity[] = ["warning", "error", "critical"];
  return Array.from({ length: 14 }, (_, index) => {
    const level = levels[index % levels.length];
    return {
      id: index + 1,
      level,
      error_code: `DEMO_${level.toUpperCase()}_${index + 1}`,
      message: `Demo ${level} event ${index + 1}`,
      method: "DEMO",
      path: `/demo/event/${index + 1}`,
      created_at: `2026-11-${String(index + 1).padStart(2, "0")}T11:00:00.000Z`,
    };
  });
}

function makeSettings(): DemoSetting[] {
  return [
    { id: 1, key: "demo.system.display_name", group: "system", description: "Tên hiển thị Demo", editable: true, updated_at: null, value_type: "string", value: "Demo system" },
    { id: 2, key: "demo.system.maintenance_mode", group: "system", description: "Chế độ bảo trì Demo", editable: true, updated_at: null, value_type: "boolean", value: false },
    { id: 3, key: "demo.pagination.default_page_size", group: "pagination", description: "Số dòng mặc định Demo", editable: true, updated_at: null, value_type: "number", value: 30 },
    { id: 4, key: "demo.session.timeout_minutes", group: "session", description: "Thời gian phiên Demo", editable: true, updated_at: null, value_type: "number", value: 30 },
    { id: 5, key: "demo.notifications.enabled", group: "notifications", description: "Thông báo Demo", editable: true, updated_at: null, value_type: "boolean", value: true },
    { id: 6, key: "demo.logs.retention_days", group: "logs", description: "Thời gian lưu Demo, chỉ đọc", editable: false, updated_at: null, value_type: "number", value: 30 },
    { id: 7, key: "demo.system.version", group: "system", description: "Phiên bản Demo, chỉ đọc", editable: false, updated_at: null, value_type: "string", value: "preview" },
  ];
}

function makePolicies(): ReadonlyMap<string, DemoSettingPolicy> {
  return new Map<string, DemoSettingPolicy>([
    ["demo.system.display_name", { editable: true, value_type: "string", min_length: 1, max_length: 100 }],
    ["demo.system.maintenance_mode", { editable: true, value_type: "boolean" }],
    ["demo.pagination.default_page_size", { editable: true, value_type: "number", min: 10, max: 100, integer: true }],
    ["demo.session.timeout_minutes", { editable: true, value_type: "number", min: 5, max: 120, integer: true }],
    ["demo.notifications.enabled", { editable: true, value_type: "boolean" }],
    ["demo.logs.retention_days", { editable: false, value_type: "number", min: 1, max: 365, integer: true }],
    ["demo.system.version", { editable: false, value_type: "string", min_length: 1, max_length: 100 }],
  ]);
}

function publicAuditLog(log: RawAuditLog): DemoAuditLog {
  return {
    ...log,
    actor: log.actor ? { ...log.actor } : null,
    scope: { ...log.scope },
    old_values: sanitizeDemoJson(log.old_values),
    new_values: sanitizeDemoJson(log.new_values),
  };
}

// An identical login without an observable store change cannot be distinguished by the lifecycle provider.
export function createDemoSystemLogsSettingsService(lifecycle: IsolatedDemoLifecycle) {
  const initialContext = lifecycle.getContext();
  const capturedId = initialContext?.status === "ready" ? initialContext.lifecycleId : null;
  let invalidated = capturedId === null;
  const audits = makeAuditFixtures();
  const errors = makeErrorFixtures();
  const settings = makeSettings();
  const policies = makePolicies();

  function authorize(permissions: readonly DemoPermission[]): DemoServiceResult<ReadyContext> {
    if (import.meta.env.VITE_USE_MOCK !== "true") {
      return { status: "unavailable", reason: "real-mode" };
    }
    const context = lifecycle.getContext();
    if (invalidated || context?.status !== "ready" || context.lifecycleId !== capturedId) {
      invalidated = true;
      return { status: "unavailable", reason: "blocked" };
    }
    if (!permissions.every((permission) => lifecycle.hasPermission(permission))) {
      return { status: "forbidden" };
    }
    return { status: "success", data: context };
  }

  return {
    listAuditLogs(input: unknown): DemoServiceResult<DemoPaginatedResult<DemoAuditLog>> {
      const auth = authorize(["monitoring.read"]);
      if (auth.status !== "success") return auth;
      const query = demoAuditLogQuerySchema.safeParse(input);
      const currentAuth = authorize(["monitoring.read"]);
      if (currentAuth.status !== "success") return currentAuth;
      if (!query.success) return validation(query.error.issues);
      const { page, per_page, user_id, action, table_name, record_id, from, to } = query.data;
      const filtered = audits.filter((log) =>
        log.scope.id === currentAuth.data.demoScopeId &&
        (user_id === undefined || log.actor?.id === user_id) &&
        (action === undefined || log.action === action) &&
        (table_name === undefined || log.table_name === table_name) &&
        (record_id === undefined || log.record_id === record_id) &&
        inDateRange(log.created_at, from, to),
      ).sort(newestFirst);
      const result = paginate(filtered, page, per_page);
      return { status: "success", data: { ...result, items: result.items.map(publicAuditLog) } };
    },
    getAuditLogDetail(input: unknown): DemoServiceResult<DemoAuditLog> {
      const auth = authorize(["monitoring.read"]);
      if (auth.status !== "success") return auth;
      const id = demoIdSchema.safeParse(input);
      if (!id.success) return validation(id.error.issues);
      const log = audits.find((item) => item.id === id.data && item.scope.id === auth.data.demoScopeId);
      return log ? { status: "success", data: publicAuditLog(log) } : notFound("id");
    },
    listErrorLogs(input: unknown): DemoServiceResult<DemoPaginatedResult<DemoErrorLog>> {
      const auth = authorize(["monitoring.read"]);
      if (auth.status !== "success") return auth;
      const query = demoErrorLogQuerySchema.safeParse(input);
      const currentAuth = authorize(["monitoring.read"]);
      if (currentAuth.status !== "success") return currentAuth;
      if (!query.success) return validation(query.error.issues);
      const { page, per_page, level, error_code, keyword, from, to } = query.data;
      const search = keyword?.toLowerCase();
      const filtered = errors.filter((log) =>
        (level === undefined || log.level === level) &&
        (error_code === undefined || log.error_code === error_code) &&
        (search === undefined || [log.message, log.error_code, log.path ?? ""].some((text) => text.toLowerCase().includes(search))) &&
        inDateRange(log.created_at, from, to),
      ).sort(newestFirst);
      const result = paginate(filtered, page, per_page);
      return { status: "success", data: { ...result, items: result.items.map((log) => ({ ...log })) } };
    },
    getErrorLogDetail(input: unknown): DemoServiceResult<DemoErrorLog> {
      const auth = authorize(["monitoring.read"]);
      if (auth.status !== "success") return auth;
      const id = demoIdSchema.safeParse(input);
      if (!id.success) return validation(id.error.issues);
      const log = errors.find((item) => item.id === id.data);
      return log ? { status: "success", data: { ...log } } : notFound("id");
    },
    listSettings(input: unknown): DemoServiceResult<readonly DemoSetting[]> {
      const auth = authorize(["system.settings.read"]);
      if (auth.status !== "success") return auth;
      const query = demoSettingsQuerySchema.safeParse(input);
      const currentAuth = authorize(["system.settings.read"]);
      if (currentAuth.status !== "success") return currentAuth;
      if (!query.success) return validation(query.error.issues);
      const { group, key } = query.data;
      return {
        status: "success",
        data: settings
          .filter((setting) => (group === undefined || setting.group === group) && (key === undefined || setting.key === key))
          .map((setting) => ({ ...setting })),
      };
    },
    updateSetting(input: unknown): DemoServiceResult<DemoSetting> {
      const auth = authorize(["system.settings.read", "system.settings.update"]);
      if (auth.status !== "success") return auth;
      const update = demoSettingUpdateSchema.safeParse(input);
      const currentAuth = authorize(["system.settings.read", "system.settings.update"]);
      if (currentAuth.status !== "success") return currentAuth;
      if (!update.success) return validation(update.error.issues);
      const index = settings.findIndex((setting) => setting.key === update.data.key);
      if (index < 0) return notFound("key");
      const setting = settings[index];
      const checked = createDemoSettingUpdateSchema(setting, policies).safeParse(update.data);
      if (!checked.success) return validation(checked.error.issues);

      const value = checked.data.value;
      const updatedAt = new Date().toISOString();
      let updated: DemoSetting;
      if (setting.value_type === "string" && typeof value === "string") {
        updated = { ...setting, value, updated_at: updatedAt };
      } else if (setting.value_type === "number" && typeof value === "number") {
        updated = { ...setting, value, updated_at: updatedAt };
      } else if (setting.value_type === "boolean" && typeof value === "boolean") {
        updated = { ...setting, value, updated_at: updatedAt };
      } else {
        throw new Error("Demo setting policy does not match the setting type.");
      }
      settings[index] = updated;
      return { status: "success", data: { ...updated } };
    },
  };
}
