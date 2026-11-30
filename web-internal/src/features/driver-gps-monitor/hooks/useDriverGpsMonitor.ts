import { useCallback, useEffect, useRef, useState } from "react";
import { USE_MOCK } from "@/core/api/axiosClient";
import { DRIVER_GPS_POLL_INTERVAL_MS } from "../driverGpsMonitor.constants";
import { DriverGpsMonitorError, getDriverGps } from "../api/driverGpsMonitor.api";
import type { DriverGpsDriver } from "../driverGpsMonitor.types";

interface UseDriverGpsMonitorArgs {
  branchId: number | null;
  allowedBranchIds: number[];
  enabled: boolean;
}

export function useDriverGpsMonitor({ branchId, allowedBranchIds, enabled }: UseDriverGpsMonitorArgs) {
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<{ branchId: number; drivers: DriverGpsDriver[]; updatedAt: Date } | null>(null);
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<{ branchId: number | null; driverId: string | null }>({ branchId: null, driverId: null });
  const requestRef = useRef(0);
  const inFlightRef = useRef<number | null>(null);
  const pendingManualRefreshRef = useRef(false);
  const hasLoadedRef = useRef(false);
  const scopedDrivers = enabled && snapshot?.branchId === branchId ? snapshot.drivers : [];
  const lastUpdated = enabled && snapshot?.branchId === branchId ? snapshot.updatedAt : null;
  const selectedDriverId = selection.branchId === branchId ? selection.driverId : null;

  const refresh = useCallback(async function refreshData(manual = false) {
    if (!enabled || branchId === null || !allowedBranchIds.includes(branchId) || !USE_MOCK) {
      requestRef.current += 1;
      setError(USE_MOCK ? null : "API thật chưa được mở: permission và contract GPS cần được xác nhận.");
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (typeof document !== "undefined" && document.visibilityState === "hidden" && !manual) return;
    if (inFlightRef.current !== null) {
      if (manual) {
        pendingManualRefreshRef.current = true;
        setRefreshing(true);
      }
      return;
    }
    const requestId = ++requestRef.current;
    inFlightRef.current = requestId;
    if (manual) setRefreshing(true);
    else if (!hasLoadedRef.current) setLoading(true);
    setError(null);
    try {
      const result = await getDriverGps(branchId, allowedBranchIds);
      if (requestId !== requestRef.current || (typeof document !== "undefined" && document.visibilityState === "hidden")) return;
      setSnapshot({ branchId, drivers: result, updatedAt: new Date() });
      setSelection((current) => current.branchId === branchId && current.driverId !== null && !result.some((driver) => driver.driver_id === current.driverId)
        ? { branchId, driverId: null }
        : current);
      hasLoadedRef.current = true;
    } catch (cause) {
      if (requestId !== requestRef.current) return;
      setError(cause instanceof DriverGpsMonitorError ? cause.message : "Không thể tải dữ liệu GPS mẫu.");
    } finally {
      const ownsInFlightRequest = inFlightRef.current === requestId;
      if (ownsInFlightRequest) inFlightRef.current = null;
      const runQueuedRefresh = ownsInFlightRequest && requestId === requestRef.current && pendingManualRefreshRef.current;
      if (ownsInFlightRequest) pendingManualRefreshRef.current = false;
      if (requestId === requestRef.current) {
        setLoading(false);
        setRefreshing(false);
        if (runQueuedRefresh) window.setTimeout(() => {
          if (requestRef.current === requestId) void refreshData(true);
        }, 0);
      }
    }
  }, [allowedBranchIds, branchId, enabled]);

  useEffect(() => {
    hasLoadedRef.current = false;
    const initialLoad = setTimeout(() => { void refresh(); }, 0);
    if (!enabled || !USE_MOCK) return () => { clearTimeout(initialLoad); requestRef.current += 1; inFlightRef.current = null; pendingManualRefreshRef.current = false; };

    let timer: ReturnType<typeof setTimeout>;
    let disposed = false;
    const schedule = () => {
      if (disposed) return;
      timer = setTimeout(async () => {
        if (document.visibilityState === "visible") await refresh();
        schedule();
      }, DRIVER_GPS_POLL_INTERVAL_MS);
    };
    schedule();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      clearTimeout(initialLoad);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      requestRef.current += 1;
      inFlightRef.current = null;
      pendingManualRefreshRef.current = false;
    };
  }, [branchId, enabled, refresh]);

  const setSelectedDriverId = useCallback((driverId: string | null) => setSelection({ branchId, driverId }), [branchId]);
  const runRefresh = useCallback(() => refresh(true), [refresh]);

  return { drivers: scopedDrivers, loading, refreshing, error, lastUpdated, query, setQuery, selectedDriverId, setSelectedDriverId, refresh: runRefresh };
}
