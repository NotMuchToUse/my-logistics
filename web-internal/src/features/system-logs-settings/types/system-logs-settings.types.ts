import type { PaginationMeta } from "../../../types/api.types";

// Demo models only; they are not backend API or database contracts.
export type DemoJsonScalar = string | number | boolean | null;
export type DemoJsonValue =
  | DemoJsonScalar
  | readonly DemoJsonValue[]
  | { readonly [key: string]: DemoJsonValue };

export type DemoPagination = PaginationMeta;

export interface DemoPaginatedResult<T> {
  items: readonly T[];
  pagination: DemoPagination;
}

export type DemoSystemTab = "audit-logs" | "error-logs" | "system-settings";

export type DemoPermission =
  | "monitoring.read"
  | "system.settings.read"
  | "system.settings.update";

export type DemoScopeId = "demo-scope-a" | "demo-scope-b";

// Demo scopes classify fixtures only; they do not represent real access.
export interface DemoScope {
  id: DemoScopeId;
  label: string;
}

// The trusted provider creates a fresh Symbol for every lifecycle change.
export type DemoLifecycleIdentity = symbol;

export interface DemoPermissionContext {
  // Only actual Auth Store permissions, including an explicit wildcard.
  permissions: readonly string[];
}

export type DemoSessionContext =
  | (DemoPermissionContext & {
      status: "ready";
      isAuthenticated: true;
      userPublicId: string;
      lifecycleId: DemoLifecycleIdentity;
      demoScopeId: DemoScopeId;
    })
  | { status: "unavailable"; lifecycleId: DemoLifecycleIdentity };

// Real scope changes invalidate Demo state but do not grant fixture access.
// The provider invalidates synchronously on session, scope or permission changes.
// dispose() removes subscriptions and makes getContext() return null.
export interface DemoSessionLifecycle {
  getContext: () => DemoSessionContext | null;
  subscribe: (listener: () => void) => () => void;
  dispose: () => void;
}

export type DemoServiceResult<T> =
  | { status: "success"; data: T }
  | { status: "unavailable"; reason: "real-mode" | "blocked" }
  | { status: "forbidden" }
  | {
      status: "validation";
      errors: Readonly<Record<string, readonly string[]>>;
    };

export interface DemoAuditActor {
  id: number;
  label: string;
}

export interface DemoAuditLog {
  id: number;
  actor: DemoAuditActor | null;
  scope: DemoScope;
  action: string;
  table_name: string;
  record_id: number | null;
  old_values: DemoSanitizedJson;
  new_values: DemoSanitizedJson;
  created_at: string;
}

export interface DemoAuditLogQuery {
  page: number;
  per_page: number;
  user_id?: number;
  action?: string;
  table_name?: string;
  record_id?: number;
  from?: string;
  to?: string;
}

export type DemoDiffPath = readonly (string | number)[];

// Values must be sanitized before constructing this tree; types alone cannot verify content.
export type DemoSanitizedJson =
  | { kind: "scalar"; value: DemoJsonScalar }
  | { kind: "array"; items: readonly DemoSanitizedJson[] }
  | { kind: "object"; entries: Readonly<Record<string, DemoSanitizedJson>> }
  | { kind: "redacted" };

export type DemoDiffSide =
  | { state: "missing" }
  | { state: "present"; value: DemoSanitizedJson };

export type DemoJsonDiffEntry =
  | {
      status: "added";
      path: DemoDiffPath;
      before: { state: "missing" };
      after: { state: "present"; value: DemoSanitizedJson };
    }
  | {
      status: "removed";
      path: DemoDiffPath;
      before: { state: "present"; value: DemoSanitizedJson };
      after: { state: "missing" };
    }
  | {
      status: "modified" | "unchanged";
      path: DemoDiffPath;
      before: { state: "present"; value: DemoSanitizedJson };
      after: { state: "present"; value: DemoSanitizedJson };
    }
  | { status: "redacted"; path: DemoDiffPath };

export type DemoErrorSeverity = "warning" | "error" | "critical";

export interface DemoErrorLog {
  id: number;
  level: DemoErrorSeverity;
  error_code: string;
  message: string;
  method: string | null;
  path: string | null;
  created_at: string;
}

export interface DemoErrorLogQuery {
  page: number;
  per_page: number;
  level?: DemoErrorSeverity;
  error_code?: string;
  keyword?: string;
  from?: string;
  to?: string;
}

export type DemoErrorResolutionState = { status: "blocked" };

export interface DemoSettingBase {
  id: number;
  key: string;
  group: string;
  description: string | null;
  editable: boolean;
  updated_at: string | null;
}

export type DemoSetting =
  | (DemoSettingBase & { value_type: "string"; value: string })
  | (DemoSettingBase & { value_type: "number"; value: number })
  | (DemoSettingBase & { value_type: "boolean"; value: boolean });

export interface DemoSettingsQuery {
  group?: string;
  key?: string;
}

export interface DemoSettingUpdate {
  key: string;
  value: string | number | boolean;
}
