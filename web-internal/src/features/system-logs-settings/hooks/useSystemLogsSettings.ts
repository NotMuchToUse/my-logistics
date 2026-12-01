import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createSystemLogsSettingsApi, type SystemLogsSettingsApi } from "../api/system-logs-settings.api.ts";
import type {
  DemoAuditLog,
  DemoAuditLogQuery,
  DemoErrorLog,
  DemoErrorLogQuery,
  DemoPaginatedResult,
  DemoPermission,
  DemoScopeId,
  DemoServiceResult,
  DemoSessionContext,
  DemoSetting,
  DemoSettingUpdate,
  DemoSettingsQuery,
} from "../types/system-logs-settings.types.ts";
import { createDemoSessionLifecycle, type IsolatedDemoLifecycle } from "../utils/demoLifecycle.ts";

type Failure = Exclude<DemoServiceResult<never>, { status: "success" }>;
type AuditFilters = Partial<Omit<DemoAuditLogQuery, "page" | "per_page">>;
type ErrorFilters = Partial<Omit<DemoErrorLogQuery, "page" | "per_page">>;

interface LoadState<T> {
  data: T | null;
  loading: boolean;
  error: Failure | null;
}

interface HookState {
  context: DemoSessionContext | null;
  auditQuery: DemoAuditLogQuery;
  audit: LoadState<DemoPaginatedResult<DemoAuditLog>>;
  auditDetail: LoadState<DemoAuditLog>;
  errorQuery: DemoErrorLogQuery;
  errors: LoadState<DemoPaginatedResult<DemoErrorLog>>;
  errorDetail: LoadState<DemoErrorLog>;
  settingsQuery: DemoSettingsQuery;
  settings: LoadState<readonly DemoSetting[]>;
  submitting: boolean;
  updateError: Failure | null;
}

interface Runtime {
  lifecycle: IsolatedDemoLifecycle;
  api: SystemLogsSettingsApi;
  id: symbol;
}

const isDemoMode = import.meta.env.VITE_USE_MOCK === "true";

function emptyLoad<T>(): LoadState<T> {
  return { data: null, loading: false, error: null };
}

function initialState(context: DemoSessionContext | null = null): HookState {
  return {
    context,
    auditQuery: { page: 1, per_page: 30 },
    audit: emptyLoad(),
    auditDetail: emptyLoad(),
    errorQuery: { page: 1, per_page: 30 },
    errors: emptyLoad(),
    errorDetail: emptyLoad(),
    settingsQuery: {},
    settings: emptyLoad(),
    submitting: false,
    updateError: null,
  };
}

function loaded<T>(result: DemoServiceResult<T>): LoadState<T> {
  return result.status === "success"
    ? { data: result.data, loading: false, error: null }
    : { data: null, loading: false, error: result };
}

function hasPermission(context: DemoSessionContext | null, permission: DemoPermission): boolean {
  return context?.status === "ready" &&
    (context.permissions.includes("*") || context.permissions.includes(permission));
}

function createHookStore() {
  let state = initialState();
  let runtime: Runtime | null = null;
  let submission: symbol | null = null;
  const listeners = new Set<() => void>();

  function publish(next: HookState) {
    state = next;
    for (const listener of listeners) listener();
  }

  function authorize(id: symbol | null, permissions: readonly DemoPermission[]): DemoServiceResult<Runtime> {
    if (!isDemoMode) return { status: "unavailable", reason: "real-mode" };
    const context = runtime?.lifecycle.getContext();
    if (!runtime || !id || runtime.id !== id || context?.status !== "ready" || context.lifecycleId !== id) {
      return { status: "unavailable", reason: "blocked" };
    }
    const activeRuntime = runtime;
    if (!permissions.every((permission) => activeRuntime.lifecycle.hasPermission(permission))) {
      return { status: "forbidden" };
    }
    return { status: "success", data: activeRuntime };
  }

  function start() {
    const lifecycle = createDemoSessionLifecycle();
    function syncLifecycle() {
      const context = lifecycle.getContext();
      runtime = context?.status === "ready"
        ? { lifecycle, api: createSystemLogsSettingsApi(lifecycle), id: context.lifecycleId }
        : null;
      submission = null;
      const next = initialState(context);
      if (runtime && hasPermission(context, "monitoring.read")) {
        next.audit = loaded(runtime.api.listAuditLogs(next.auditQuery));
        next.errors = loaded(runtime.api.listErrorLogs(next.errorQuery));
      }
      if (runtime && hasPermission(context, "system.settings.read")) {
        next.settings = loaded(runtime.api.listSettings(next.settingsQuery));
      }
      publish(next);
    }
    const unsubscribe = lifecycle.subscribe(syncLifecycle);
    syncLifecycle();
    return () => {
      runtime = null;
      submission = null;
      unsubscribe();
      lifecycle.dispose();
      publish(initialState());
    };
  }

  function refreshAudit(id: symbol | null): DemoServiceResult<DemoPaginatedResult<DemoAuditLog>> {
    const access = authorize(id, ["monitoring.read"]);
    if (access.status !== "success") return access;
    const result = access.data.api.listAuditLogs(state.auditQuery);
    if (authorize(id, ["monitoring.read"]).status === "success") {
      publish({ ...state, audit: loaded(result) });
    }
    return result;
  }

  function refreshErrors(id: symbol | null): DemoServiceResult<DemoPaginatedResult<DemoErrorLog>> {
    const access = authorize(id, ["monitoring.read"]);
    if (access.status !== "success") return access;
    const result = access.data.api.listErrorLogs(state.errorQuery);
    if (authorize(id, ["monitoring.read"]).status === "success") {
      publish({ ...state, errors: loaded(result) });
    }
    return result;
  }

  function refreshSettings(id: symbol | null, query: DemoSettingsQuery): DemoServiceResult<readonly DemoSetting[]> {
    const access = authorize(id, ["system.settings.read"]);
    if (access.status !== "success") return access;
    const result = access.data.api.listSettings(query);
    if (authorize(id, ["system.settings.read"]).status === "success") {
      publish({ ...state, settings: loaded(result) });
    }
    return result;
  }

  function changeAuditQuery(id: symbol | null, patch: Partial<DemoAuditLogQuery>): DemoServiceResult<null> {
    const access = authorize(id, ["monitoring.read"]);
    if (access.status !== "success") return access;
    const auditQuery = { ...state.auditQuery, ...patch };
    const result = access.data.api.listAuditLogs(auditQuery);
    const current = authorize(id, ["monitoring.read"]);
    if (current.status !== "success") return current;
    publish({ ...state, auditQuery, audit: loaded(result) });
    return { status: "success", data: null };
  }

  function changeErrorQuery(id: symbol | null, patch: Partial<DemoErrorLogQuery>): DemoServiceResult<null> {
    const access = authorize(id, ["monitoring.read"]);
    if (access.status !== "success") return access;
    const errorQuery = { ...state.errorQuery, ...patch };
    const result = access.data.api.listErrorLogs(errorQuery);
    const current = authorize(id, ["monitoring.read"]);
    if (current.status !== "success") return current;
    publish({ ...state, errorQuery, errors: loaded(result) });
    return { status: "success", data: null };
  }

  function setAuditFilters(id: symbol | null, filters: AuditFilters): DemoServiceResult<null> {
    return changeAuditQuery(id, { ...filters, page: 1, per_page: state.auditQuery.per_page });
  }

  function setErrorFilters(id: symbol | null, filters: ErrorFilters): DemoServiceResult<null> {
    return changeErrorQuery(id, { ...filters, page: 1, per_page: state.errorQuery.per_page });
  }

  function setSettingsFilters(id: symbol | null, filters: DemoSettingsQuery): DemoServiceResult<null> {
    const access = authorize(id, ["system.settings.read"]);
    if (access.status !== "success") return access;
    const settingsQuery = { ...filters };
    const result = access.data.api.listSettings(settingsQuery);
    const current = authorize(id, ["system.settings.read"]);
    if (current.status !== "success") return current;
    publish({ ...state, settingsQuery, settings: loaded(result) });
    return { status: "success", data: null };
  }

  function openAuditDetail(id: symbol | null, recordId: number): DemoServiceResult<DemoAuditLog> {
    const access = authorize(id, ["monitoring.read"]);
    if (access.status !== "success") return access;
    const result = access.data.api.getAuditLogDetail(recordId);
    if (authorize(id, ["monitoring.read"]).status === "success") {
      publish({ ...state, auditDetail: loaded(result) });
    }
    return result;
  }

  function openErrorDetail(id: symbol | null, recordId: number): DemoServiceResult<DemoErrorLog> {
    const access = authorize(id, ["monitoring.read"]);
    if (access.status !== "success") return access;
    const result = access.data.api.getErrorLogDetail(recordId);
    if (authorize(id, ["monitoring.read"]).status === "success") {
      publish({ ...state, errorDetail: loaded(result) });
    }
    return result;
  }

  function closeDetail(id: symbol | null, kind: "audit" | "error"): DemoServiceResult<null> {
    const access = authorize(id, ["monitoring.read"]);
    if (access.status !== "success") return access;
    publish(kind === "audit"
      ? { ...state, auditDetail: emptyLoad() }
      : { ...state, errorDetail: emptyLoad() });
    return { status: "success", data: null };
  }

  async function updateSetting(id: symbol | null, input: DemoSettingUpdate): Promise<DemoServiceResult<DemoSetting>> {
    const access = authorize(id, ["system.settings.read", "system.settings.update"]);
    if (access.status !== "success") return access;
    if (submission !== null) return { status: "unavailable", reason: "blocked" };
    const currentSubmission = Symbol();
    submission = currentSubmission;
    publish({ ...state, submitting: true, updateError: null });
    try {
      const copy = { ...input };
      const beforeSubmit = authorize(id, ["system.settings.read", "system.settings.update"]);
      if (beforeSubmit.status !== "success") return beforeSubmit;
      await Promise.resolve();
      const current = authorize(id, ["system.settings.read", "system.settings.update"]);
      if (current.status !== "success") return current;
      const result = current.data.api.updateSetting(copy);
      const after = authorize(id, ["system.settings.read", "system.settings.update"]);
      if (after.status !== "success") return after;
      const settings = result.status === "success"
        ? loaded(after.data.api.listSettings(state.settingsQuery))
        : state.settings;
      const finalAccess = authorize(id, ["system.settings.read", "system.settings.update"]);
      if (finalAccess.status !== "success") return finalAccess;
      publish({ ...state, settings, updateError: result.status === "success" ? null : result });
      return result;
    } finally {
      if (submission === currentSubmission) {
        submission = null;
        if (authorize(id, ["system.settings.read", "system.settings.update"]).status === "success") {
          publish({ ...state, submitting: false });
        }
      }
    }
  }

  function setDemoScope(id: symbol | null, scope: DemoScopeId): DemoServiceResult<null> {
    const access = authorize(id, []);
    if (access.status !== "success") return access;
    access.data.lifecycle.setDemoScope(scope);
    return { status: "success", data: null };
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    start,
    refreshAudit,
    refreshErrors,
    refreshSettings,
    changeAuditQuery,
    changeErrorQuery,
    setAuditFilters,
    setErrorFilters,
    setSettingsFilters,
    openAuditDetail,
    openErrorDetail,
    closeDetail,
    updateSetting,
    setDemoScope,
  };
}

export function useSystemLogsSettings() {
  const [store] = useState(createHookStore);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  useEffect(() => store.start(), [store]);

  const sessionId = state.context?.lifecycleId ?? null;
  const canReadLogs = hasPermission(state.context, "monitoring.read");
  const canReadSettings = hasPermission(state.context, "system.settings.read");
  const canUpdateSettings = canReadSettings && hasPermission(state.context, "system.settings.update");

  const refreshAudit = useCallback(
    () => store.refreshAudit(sessionId),
    [store, sessionId],
  );
  const refreshErrors = useCallback(
    () => store.refreshErrors(sessionId),
    [store, sessionId],
  );
  const refreshSettings = useCallback(
    () => store.refreshSettings(sessionId, state.settingsQuery),
    [store, sessionId, state.settingsQuery],
  );

  return {
    isDemoMode,
    contextStatus: state.context?.status ?? "unavailable",
    get lifecycleId(): symbol | null {
      return state.context?.status === "ready" ? state.context.lifecycleId : null;
    },
    demoScopeId: state.context?.status === "ready" ? state.context.demoScopeId : null,
    canReadLogs,
    canReadSettings,
    canUpdateSettings,
    audit: { ...state.audit, filters: { ...state.auditQuery }, empty: state.audit.data !== null && state.audit.data.items.length === 0, detail: state.auditDetail },
    errors: { ...state.errors, filters: { ...state.errorQuery }, empty: state.errors.data !== null && state.errors.data.items.length === 0, detail: state.errorDetail, resolution: { status: "blocked" as const } },
    settings: { ...state.settings, filters: { ...state.settingsQuery }, empty: state.settings.data !== null && state.settings.data.length === 0, submitting: state.submitting, updateError: state.updateError },
    setDemoScope: (scope: DemoScopeId) => store.setDemoScope(sessionId, scope),
    setAuditFilters: (filters: AuditFilters) => store.setAuditFilters(sessionId, filters),
    setAuditPage: (page: number) => store.changeAuditQuery(sessionId, { page }),
    setAuditPageSize: (per_page: number) => store.changeAuditQuery(sessionId, { page: 1, per_page }),
    refreshAudit,
    openAuditDetail: (id: number) => store.openAuditDetail(sessionId, id),
    closeAuditDetail: () => store.closeDetail(sessionId, "audit"),
    setErrorFilters: (filters: ErrorFilters) => store.setErrorFilters(sessionId, filters),
    setErrorPage: (page: number) => store.changeErrorQuery(sessionId, { page }),
    setErrorPageSize: (per_page: number) => store.changeErrorQuery(sessionId, { page: 1, per_page }),
    refreshErrors,
    openErrorDetail: (id: number) => store.openErrorDetail(sessionId, id),
    closeErrorDetail: () => store.closeDetail(sessionId, "error"),
    setSettingsFilters: (filters: DemoSettingsQuery) => store.setSettingsFilters(sessionId, filters),
    refreshSettings,
    updateSetting: (input: DemoSettingUpdate) => store.updateSetting(sessionId, input),
  };
}
