import { useCallback, useEffect, useState } from "react";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import {
  cancelCashCollection,
  createCashCollection,
  getCashCollections,
  getCodHoldings,
  lockCashCollection,
  type CashCollectionApi,
  type CodHoldingItem,
} from "../api/branch-cod-collection.api";
import type {
  DemoBranchScope,
  DemoCashCollection,
  DemoCollectionItem,
  DemoDebtShipment,
  DemoDriver,
  DemoDriverDebt,
  DemoScanResult,
  DemoVnd,
} from "../types/branch-cod-collection.types";

type ActionResult =
  | { ok: true }
  | { ok: false; reason: "unavailable" | "invalid_state" | "invalid_data"; message?: string };

function extractApiError(cause: unknown, fallback: string): string {
  if (typeof cause === "object" && cause !== null && "response" in cause) {
    const data = (cause as { response?: { data?: { error?: { message?: string }; message?: string } } }).response?.data;
    if (data?.error?.message) return data.error.message;
    if (data?.message) return data.message;
  }
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

export function useBranchCodCollection() {
  const auth = useAuthStore();
  const branchScope = useBranchScopeStore();
  const [holdings, setHoldings] = useState<CodHoldingItem[]>([]);
  const [history, setHistory] = useState<CashCollectionApi[]>([]);
  const [selectedDriverId, setSelectedDriverId] = useState<number | null>(null);
  const [scanned, setScanned] = useState<DemoCollectionItem[]>([]);
  const [currentCollection, setCurrentCollection] = useState<CashCollectionApi | null>(null);
  const [lastScan, setLastScan] = useState<DemoScanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const active = branchScope.activeScope;
  const scope: DemoBranchScope | null = active && ["branch", "post_office"].includes(active.scope_type) && active.branch_id
    ? { scope_type: active.scope_type, branch_id: active.branch_id, warehouse_id: active.warehouse_id }
    : null;
  const hasRead = auth.isAuthenticated && auth.hasPermission("finance.read");
  const hasCollect = auth.isAuthenticated && auth.hasPermission("finance.collect");
  const isScopeValid = scope !== null;

  const load = useCallback(async (preferredPublicId?: string | null): Promise<CashCollectionApi[] | null> => {
    if (!hasRead || !scope) return null;
    setLoading(true);
    setError(null);
    try {
      const [holdingData, collectionData] = await Promise.all([
        getCodHoldings(scope.branch_id ?? undefined),
        getCashCollections({ branch_id: scope.branch_id ?? 0 }),
      ]);
      setHoldings(holdingData.items);
      setHistory(collectionData);
      const activeDraft = collectionData.find((row) => row.status === "draft") ?? null;
      if (preferredPublicId !== undefined) {
        const target = preferredPublicId
          ? collectionData.find((row) => row.public_id === preferredPublicId) ?? null
          : activeDraft;
        setCurrentCollection(target);
      } else {
        setCurrentCollection((prev) => {
          if (prev) {
            const refreshed = collectionData.find((row) => row.public_id === prev.public_id);
            if (refreshed) return refreshed;
          }
          return activeDraft;
        });
      }
      return collectionData;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể tải dữ liệu thu tiền COD.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [hasRead, scope?.branch_id, scope?.scope_type]);

  useEffect(() => {
    setSelectedDriverId(null);
    setScanned([]);
    setCurrentCollection(null);
    setLastScan(null);
    void load();
  }, [load, scope?.branch_id]);

  const driverMap = new Map<number, { id: string; name: string; branchId: number }>();
  const shipmentsByDriver = new Map<number, DemoDebtShipment[]>();
  for (const item of holdings) {
    if (!item.driver_id || item.branch_id === null) continue;
    if (!driverMap.has(item.driver_id)) {
      driverMap.set(item.driver_id, {
        id: String(item.driver_id),
        name: (item as CodHoldingItem & { driver_name?: string | null }).driver_name ?? `Tài xế #${item.driver_id}`,
        branchId: item.branch_id,
      });
    }
  }
  for (const item of holdings) {
    if (!item.driver_id) continue;
    const line: DemoDebtShipment = {
      shipmentId: String(item.shipment_id),
      barcode: item.tracking_code,
      codTransactions: [{ id: String(item.cod_id), status: "driver_holding" }],
      codAmount: item.cod_amount as DemoVnd,
      freightAmount: 0 as DemoVnd,
      amountDue: item.cod_amount as DemoVnd,
    };
    shipmentsByDriver.set(item.driver_id, [...(shipmentsByDriver.get(item.driver_id) ?? []), line]);
  }

  const drivers: DemoDriver[] = [...driverMap.values()];
  const driverDebts: DemoDriverDebt[] = [...shipmentsByDriver.entries()].map(([driverId, shipments]) => {
    const driver = driverMap.get(driverId)!;
    const total = shipments.reduce((sum, item) => sum + item.amountDue, 0) as DemoVnd;
    return { driver, scope: scope ?? { scope_type: "branch", branch_id: driver.branchId, warehouse_id: null }, shipments, totalDebt: total };
  });
  const selectedDebt = selectedDriverId === null
    ? null
    : driverDebts.find((debt) => Number(debt.driver.id) === selectedDriverId) ?? null;
  const selectedDriver = selectedDebt?.driver ?? null;
  const scannedTotal = scanned.length ? scanned.reduce((sum, item) => sum + item.amountDue, 0) as DemoVnd : null;

  const selectDriver = (driverId: string): ActionResult => {
    if (scanned.length > 0 || currentCollection?.status === "draft") return { ok: false, reason: "invalid_state" };
    if (!driverMap.has(Number(driverId))) return { ok: false, reason: "invalid_state" };
    setSelectedDriverId(Number(driverId));
    setLastScan(null);
    return { ok: true };
  };

  const scanBarcode = (barcode: string): DemoScanResult | null => {
    if (!selectedDebt || !hasCollect) return null;
    const clean = barcode.trim();
    if (!clean) return { type: "invalid" };
    const item = selectedDebt.shipments.find((shipment) => shipment.barcode === clean);
    if (!item) {
      const existsElsewhere = driverDebts.some((debt) => debt.driver.id !== selectedDebt.driver.id &&
        debt.shipments.some((shipment) => shipment.barcode === clean));
      return existsElsewhere ? { type: "wrong_driver" } : { type: "not_found" };
    }
    if (scanned.some((entry) => entry.shipmentId === item.shipmentId)) return { type: "duplicate" };
    const copied = { ...item, codTransactions: item.codTransactions.map((transaction) => ({ ...transaction })) };
    setScanned((current) => [...current, copied]);
    const result: DemoScanResult = { type: "added", item: copied };
    setLastScan(result);
    return result;
  };

  const removeScanned = (shipmentId: string): ActionResult => {
    setScanned((current) => current.filter((item) => item.shipmentId !== shipmentId));
    return { ok: true };
  };
  const clearScanned = (): ActionResult => {
    setScanned([]);
    setLastScan(null);
    return { ok: true };
  };

  const createCollection = async (): Promise<ActionResult> => {
    if (!scope?.branch_id || !selectedDriverId || !scanned.length || !hasCollect) return { ok: false, reason: "unavailable" };
    setProcessing(true);
    setError(null);
    try {
      const created = await createCashCollection({
        branch_id: scope.branch_id,
        driver_id: selectedDriverId,
        cod_ids: scanned
          .map((item) => Number(item.codTransactions[0]?.id ?? 0))
          .filter((id) => Number.isInteger(id) && id > 0),
      });
      setScanned([]);
      await load(created.public_id);
      return { ok: true };
    } catch (cause) {
      const msg = extractApiError(cause, "Không thể tạo bảng kê.");
      setError(msg);
      return { ok: false, reason: "invalid_data", message: msg };
    } finally {
      setProcessing(false);
    }
  };

  const lockCollection = async (id: string): Promise<ActionResult> => {
    const row = history.find((item) => item.public_id === id) ?? currentCollection;
    if (!row) return { ok: false, reason: "invalid_state" };
    setProcessing(true);
    setError(null);
    try {
      await lockCashCollection(row.public_id, row.version);
      await load(null);
      return { ok: true };
    } catch (cause) {
      const msg = extractApiError(cause, "Không thể khóa bảng kê.");
      setError(msg);
      return { ok: false, reason: "invalid_data", message: msg };
    } finally {
      setProcessing(false);
    }
  };

  const cancelCollection = async (id: string): Promise<ActionResult> => {
    const row = history.find((item) => item.public_id === id) ?? currentCollection;
    if (!row) return { ok: false, reason: "invalid_state" };
    setProcessing(true);
    setError(null);
    try {
      await cancelCashCollection(row.public_id, row.version, "Hủy theo yêu cầu của chi nhánh");
      await load(null);
      return { ok: true };
    } catch (cause) {
      const msg = extractApiError(cause, "Không thể hủy bảng kê.");
      setError(msg);
      return { ok: false, reason: "invalid_data", message: msg };
    } finally {
      setProcessing(false);
    }
  };

  const historyCollections: DemoCashCollection[] = history.map((row) => ({
    id: row.public_id,
    driverId: String(row.driver_id),
    branchId: row.branch_id,
    scope: scope ?? { scope_type: "branch", branch_id: row.branch_id, warehouse_id: null },
    items: [],
    totalAmount: row.total_amount as DemoVnd,
    shipmentCount: row.shipment_count,
    status: row.status,
  }));
  const current = currentCollection ? historyCollections.find((item) => item.id === currentCollection.public_id) ?? null : null;

  return {
    isMockMode: false,
    hasRead,
    hasCollect,
    scope,
    isScopeValid,
    isProcessing: loading || processing,
    error,
    drivers,
    driverDebts,
    selectedDriver,
    currentDebt: selectedDebt,
    scanned,
    scannedTotal,
    currentCollection: current,
    history: historyCollections,
    lastScan,
    canCreate: !!selectedDriver && !!scanned.length && hasCollect,
    canLock: !!current && current.status === "draft" && hasCollect,
    canCancel: !!current && current.status === "draft" && hasCollect,
    canStartNew: hasCollect,
    selectDriver,
    scanBarcode,
    removeScanned,
    clearScanned,
    createCollection,
    lockCollection,
    cancelCollection,
    startNewCollection: (): ActionResult => { setCurrentCollection(null); setScanned([]); return { ok: true }; },
  };
}

