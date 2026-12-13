import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { createSystemLogsSettingsApi, type SystemLogsSettingsApi } from "../api/system-logs-settings.api";
import type {
  DemoAuditLog,
  DemoAuditLogQuery,
  DemoErrorLog,
  DemoErrorLogQuery,
  DemoPaginatedResult,
  DemoPermission,
  DemoScopeId,
  DemoServiceResult,
  DemoSetting,
  DemoSettingUpdate,
  DemoSettingsQuery,
} from "../types/system-logs-settings.types";

type Failure = Exclude<DemoServiceResult<never>, { status: "success" }>;
interface LoadState<T> { data: T | null; loading: boolean; error: Failure | null }

function emptyLoad<T>(): LoadState<T> { return { data: null, loading: false, error: null } }
function loaded<T>(result: DemoServiceResult<T>): LoadState<T> {
  return result.status === "success"
    ? { data: result.data, loading: false, error: null }
    : { data: null, loading: false, error: result };
}

export function useSystemLogsSettings() {
  const permissions = useAuthStore((state) => state.permissions);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const lifecycleId = useMemo(() => Symbol("system-logs-settings"), []);
  const api = useMemo<SystemLogsSettingsApi>(() => createSystemLogsSettingsApi(), []);
  const [auditQuery, setAuditQuery] = useState<DemoAuditLogQuery>({ page: 1, per_page: 30 });
  const [errorQuery, setErrorQuery] = useState<DemoErrorLogQuery>({ page: 1, per_page: 30 });
  const [settingsQuery, setSettingsQuery] = useState<DemoSettingsQuery>({});
  const [audit, setAudit] = useState<LoadState<DemoPaginatedResult<DemoAuditLog>>>(emptyLoad);
  const [auditDetail, setAuditDetail] = useState<LoadState<DemoAuditLog>>(emptyLoad);
  const [errors, setErrors] = useState<LoadState<DemoPaginatedResult<DemoErrorLog>>>(emptyLoad);
  const [errorDetail, setErrorDetail] = useState<LoadState<DemoErrorLog>>(emptyLoad);
  const [settings, setSettings] = useState<LoadState<readonly DemoSetting[]>>(emptyLoad);
  const [submitting, setSubmitting] = useState(false);
  const [updateError, setUpdateError] = useState<Failure | null>(null);

  const hasPermission = useCallback((permission: DemoPermission) =>
    permissions.includes("*") || permissions.includes(permission), [permissions]);
  const canReadLogs = isAuthenticated && hasPermission("monitoring.read");
  const canReadSettings = isAuthenticated && hasPermission("system.settings.read");
  const canUpdateSettings = canReadSettings && hasPermission("system.settings.update");

  const refreshAudit = useCallback(async () => {
    if (!canReadLogs) return { status: "forbidden" as const };
    setAudit((current) => ({ ...current, loading: true, error: null }));
    const result = await api.listAuditLogs(auditQuery);
    setAudit(loaded(result));
    return result;
  }, [api, auditQuery, canReadLogs]);

  const refreshErrors = useCallback(async () => {
    if (!canReadLogs) return { status: "forbidden" as const };
    setErrors((current) => ({ ...current, loading: true, error: null }));
    const result = await api.listErrorLogs(errorQuery);
    setErrors(loaded(result));
    return result;
  }, [api, errorQuery, canReadLogs]);

  const refreshSettings = useCallback(async () => {
    if (!canReadSettings) return { status: "forbidden" as const };
    setSettings((current) => ({ ...current, loading: true, error: null }));
    const result = await api.listSettings(settingsQuery);
    setSettings(loaded(result));
    return result;
  }, [api, settingsQuery, canReadSettings]);

  useEffect(() => {
    if (canReadLogs) void refreshAudit();
  }, [refreshAudit, canReadLogs]);
  useEffect(() => {
    if (canReadLogs) void refreshErrors();
  }, [refreshErrors, canReadLogs]);
  useEffect(() => {
    if (canReadSettings) void refreshSettings();
  }, [refreshSettings, canReadSettings]);

  const setAuditFilters = useCallback((filters: Partial<Omit<DemoAuditLogQuery, "page" | "per_page">>) => {
    setAuditQuery((current) => ({ ...current, ...filters, page: 1 }));
    return { status: "success" as const, data: null };
  }, []);
  const setErrorFilters = useCallback((filters: Partial<Omit<DemoErrorLogQuery, "page" | "per_page">>) => {
    setErrorQuery((current) => ({ ...current, ...filters, page: 1 }));
    return { status: "success" as const, data: null };
  }, []);
  const setSettingsFilters = useCallback((filters: DemoSettingsQuery) => {
    setSettingsQuery(filters);
    return { status: "success" as const, data: null };
  }, []);

  const openAuditDetail = useCallback(async (id: number): Promise<DemoServiceResult<DemoAuditLog>> => {
    if (!canReadLogs) return { status: "forbidden" as const };
    const fallback = audit.data?.items.find((item) => item.id === id) ?? null;
    setAuditDetail({ data: fallback, loading: true, error: null });
    try {
      const result = await api.getAuditLogDetail(id);
      setAuditDetail(loaded(result));
      return result;
    } catch {
      if (fallback) {
        const recovered = { status: "success" as const, data: fallback };
        setAuditDetail(loaded(recovered));
        return recovered;
      }
      const failure: Failure = { status: "validation", errors: { id: ["Không thể tải chi tiết nhật ký."] } };
      setAuditDetail(loaded(failure));
      return failure;
    }
  }, [api, audit.data, canReadLogs]);
  const openErrorDetail = useCallback(async (id: number): Promise<DemoServiceResult<DemoErrorLog>> => {
    if (!canReadLogs) return { status: "forbidden" as const };
    const fallback = errors.data?.items.find((item) => item.id === id) ?? null;
    setErrorDetail({ data: fallback, loading: true, error: null });
    try {
      const result = await api.getErrorLogDetail(id);
      setErrorDetail(loaded(result));
      return result;
    } catch {
      if (fallback) {
        const recovered = { status: "success" as const, data: fallback };
        setErrorDetail(loaded(recovered));
        return recovered;
      }
      const failure: Failure = { status: "validation", errors: { id: ["Không thể tải chi tiết lỗi."] } };
      setErrorDetail(loaded(failure));
      return failure;
    }
  }, [api, errors.data, canReadLogs]);

  const updateSetting = useCallback(async (input: DemoSettingUpdate): Promise<DemoServiceResult<DemoSetting>> => {
    if (!canUpdateSettings) return { status: "forbidden" };
    setSubmitting(true);
    setUpdateError(null);
    try {
      const result = await api.updateSetting(input);
      if (result.status === "success") await refreshSettings();
      else setUpdateError(result);
      return result;
    } finally {
      setSubmitting(false);
    }
  }, [api, canUpdateSettings, refreshSettings]);

  return {
    isDemoMode: true,
    contextStatus: isAuthenticated ? "ready" as const : "unavailable" as const,
    lifecycleId,
    demoScopeId: null,
    canReadLogs,
    canReadSettings,
    canUpdateSettings,
    audit: { ...audit, filters: auditQuery, empty: audit.data !== null && audit.data.items.length === 0, detail: auditDetail },
    errors: { ...errors, filters: errorQuery, empty: errors.data !== null && errors.data.items.length === 0, detail: errorDetail },
    settings: { ...settings, filters: settingsQuery, empty: settings.data !== null && settings.data.length === 0, submitting, updateError },
    setDemoScope: (_scope: DemoScopeId) => ({ status: "success" as const, data: null }),
    setAuditFilters,
    setAuditPage: (page: number) => setAuditQuery((current) => ({ ...current, page })),
    setAuditPageSize: (per_page: number) => setAuditQuery((current) => ({ ...current, page: 1, per_page })),
    refreshAudit,
    openAuditDetail,
    closeAuditDetail: () => { setAuditDetail(emptyLoad()); return { status: "success" as const, data: null }; },
    setErrorFilters,
    setErrorPage: (page: number) => setErrorQuery((current) => ({ ...current, page })),
    setErrorPageSize: (per_page: number) => setErrorQuery((current) => ({ ...current, page: 1, per_page })),
    refreshErrors,
    openErrorDetail,
    closeErrorDetail: () => { setErrorDetail(emptyLoad()); return { status: "success" as const, data: null }; },
    setSettingsFilters,
    refreshSettings,
    updateSetting,
  };
}
