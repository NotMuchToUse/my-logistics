import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { DriverGpsDriver } from "../driverGpsMonitor.types";

const api = vi.hoisted(() => {
  vi.stubEnv("VITE_USE_MOCK", "true");
  return { getDriverGps: vi.fn() };
});
vi.mock("../api/driverGpsMonitor.api", () => ({
  getDriverGps: api.getDriverGps,
  DriverGpsMonitorError: class DriverGpsMonitorError extends Error {},
}));

import { useDriverGpsMonitor } from "../hooks/useDriverGpsMonitor";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function driver(driverId: string, branchId: number): DriverGpsDriver {
  return { driver_id: driverId, branch_id: branchId, full_name: driverId, employee_code: driverId, role_label: null, latitude: 0, longitude: 0, speed_kmh: null, battery_percent: null, recorded_at: "2026-11-29T08:00:00+07:00" };
}

describe("useDriverGpsMonitor lifecycle", () => {
  afterEach(() => {
    cleanup();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    vi.clearAllTimers();
    vi.useRealTimers();
    api.getDriverGps.mockReset();
  });

  it("ignores stale responses during an A to B to A scope switch", async () => {
    vi.useFakeTimers();
    const firstA = deferred<DriverGpsDriver[]>();
    const branchB = deferred<DriverGpsDriver[]>();
    const secondA = deferred<DriverGpsDriver[]>();
    api.getDriverGps.mockReturnValueOnce(firstA.promise).mockReturnValueOnce(branchB.promise).mockReturnValueOnce(secondA.promise);
    const allowedBranchIds = [3, 4];
    const { result, rerender } = renderHook(({ branchId }: { branchId: number }) => useDriverGpsMonitor({ branchId, allowedBranchIds, enabled: true }), { initialProps: { branchId: 3 } });

    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(1);
    rerender({ branchId: 4 });
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(2);
    rerender({ branchId: 3 });
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(3);

    await act(async () => { secondA.resolve([driver("latest-branch-a", 3)]); await secondA.promise; });
    expect(result.current.drivers.map((entry) => entry.driver_id)).toEqual(["latest-branch-a"]);
    await act(async () => { firstA.resolve([driver("stale-branch-a", 3)]); await firstA.promise; });
    await act(async () => { branchB.resolve([driver("stale-branch-b", 4)]); await branchB.promise; });
    expect(result.current.drivers.map((entry) => entry.driver_id)).toEqual(["latest-branch-a"]);
  });

  it("does not overlap polling requests and cleans its timer on unmount", async () => {
    vi.useFakeTimers();
    const request = deferred<DriverGpsDriver[]>();
    api.getDriverGps.mockReturnValue(request.promise);
    const allowedBranchIds = [3];
    const { unmount } = renderHook(() => useDriverGpsMonitor({ branchId: 3, allowedBranchIds, enabled: true }));

    await act(async () => { await vi.advanceTimersByTimeAsync(30_001); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(1);
    await act(async () => { request.resolve([driver("late", 3)]); await request.promise; });
  });

  it("coalesces repeated manual refresh during an active request", async () => {
    vi.useFakeTimers();
    const first = deferred<DriverGpsDriver[]>();
    const second = deferred<DriverGpsDriver[]>();
    api.getDriverGps.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const allowedBranchIds = [3];
    const { result } = renderHook(() => useDriverGpsMonitor({ branchId: 3, allowedBranchIds, enabled: true }));

    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(1);
    act(() => {
      result.current.refresh();
      result.current.refresh();
    });
    expect(api.getDriverGps).toHaveBeenCalledTimes(1);
    await act(async () => { first.resolve([driver("initial", 3)]); await first.promise; });
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(2);
    await act(async () => { second.resolve([driver("manual-refresh", 3)]); await second.promise; });
    expect(result.current.drivers.map((entry) => entry.driver_id)).toEqual(["manual-refresh"]);
  });

  it("polls every 30 seconds after a successful request", async () => {
    vi.useFakeTimers();
    api.getDriverGps.mockResolvedValue([]);
    const allowedBranchIds = [3];
    renderHook(() => useDriverGpsMonitor({ branchId: 3, allowedBranchIds, enabled: true }));
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(29_998); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(2);
  });

  it("clears a selected driver when a refreshed snapshot no longer contains that driver", async () => {
    vi.useFakeTimers();
    api.getDriverGps.mockResolvedValueOnce([driver("selected", 3)]).mockResolvedValueOnce([driver("remaining", 3)]);
    const allowedBranchIds = [3];
    const { result } = renderHook(() => useDriverGpsMonitor({ branchId: 3, allowedBranchIds, enabled: true }));
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    act(() => result.current.setSelectedDriverId("selected"));
    expect(result.current.selectedDriverId).toBe("selected");
    await act(async () => { result.current.refresh(); await Promise.resolve(); });
    expect(result.current.selectedDriverId).toBeNull();
    expect(result.current.drivers.map((entry) => entry.driver_id)).toEqual(["remaining"]);
  });

  it("keeps the last successful snapshot visible and reports a later refresh failure", async () => {
    vi.useFakeTimers();
    api.getDriverGps.mockResolvedValueOnce([driver("last-good", 3)]).mockRejectedValueOnce(new Error("simulated offline"));
    const allowedBranchIds = [3];
    const { result } = renderHook(() => useDriverGpsMonitor({ branchId: 3, allowedBranchIds, enabled: true }));
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.lastUpdated).not.toBeNull();
    await act(async () => { result.current.refresh(); await Promise.resolve(); });
    expect(result.current.error).toBeTruthy();
    expect(result.current.lastUpdated).not.toBeNull();
    expect(result.current.drivers.map((entry) => entry.driver_id)).toEqual(["last-good"]);
  });

  it("pauses hidden-tab polling, refreshes on return, and does not retry a failed request immediately", async () => {
    vi.useFakeTimers();
    api.getDriverGps.mockRejectedValueOnce(new Error("simulated timeout")).mockResolvedValueOnce([driver("visible-again", 3)]);
    const allowedBranchIds = [3];
    const { result } = renderHook(() => useDriverGpsMonitor({ branchId: 3, allowedBranchIds, enabled: true }));
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.error).toBeTruthy();
    expect(api.getDriverGps).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); await Promise.resolve(); });
    expect(api.getDriverGps).toHaveBeenCalledTimes(2);
    expect(result.current.drivers.map((entry) => entry.driver_id)).toEqual(["visible-again"]);
  });
});
