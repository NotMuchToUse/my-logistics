import { useCallback, useEffect, useMemo, useState } from "react";
import {
  calculateLoadSummary,
  validateScannedItem,
  warehouseOutboundLinehaulApi,
  type OutboundLinehaulReceipt,
} from "../api/warehouse-outbound-linehaul.api";
import { mawbNumberSchema } from "../schemas/warehouse-outbound-linehaul.schema";
import type {
  OutboundDraftConfirmation,
  OutboundLinehaulDataset,
  OutboundScannedItem,
  OutboundTransportMode,
} from "../types/warehouse-outbound-linehaul.types";

export function useWarehouseOutboundLinehaul(activeWarehouseId: number | null) {
  const [dataset, setDataset] = useState<OutboundLinehaulDataset | null>(null);
  const [items, setItems] = useState<OutboundScannedItem[]>([]);
  const [receipt, setReceipt] = useState<OutboundLinehaulReceipt | null>(null);
  const [targetWarehouseId, setTargetWarehouseId] = useState<number | null>(null);
  const [transportMode, setTransportMode] = useState<OutboundTransportMode>("vehicle");
  const [vehicleId, setVehicleId] = useState<number | null>(null);
  const [partnerId, setPartnerId] = useState<number | null>(null);
  const [mawbNumber, setMawbNumber] = useState("");
  const [scanCode, setScanCode] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmation, setConfirmation] = useState<OutboundDraftConfirmation | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    void warehouseOutboundLinehaulApi.readDataset().then((response) => {
      if (!active) return;
      setDataset(response.data);
      setItems([]);
      setReceipt(null);
      setConfirmation(null);
      setErrorMessage(null);
      const originId = response.data.warehouses.some(
        (warehouse) => warehouse.id === activeWarehouseId,
      )
        ? activeWarehouseId
        : response.data.warehouses[0]?.id ?? null;
      const firstTarget = response.data.warehouses.find(
        (warehouse) => warehouse.id !== originId,
      );
      if (firstTarget) setTargetWarehouseId(firstTarget.id);
      setVehicleId(
        response.data.vehicles.find((vehicle) => vehicle.status === "available")?.id ?? null,
      );
      setPartnerId(
        response.data.partners.find((partner) => partner.is_active === 1)?.id ?? null,
      );
      setIsLoading(false);
    }).catch((error: unknown) => {
      if (!active) return;
      setErrorMessage(error instanceof Error ? error.message : "Không tải được dữ liệu kho.");
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [activeWarehouseId]);

  useEffect(() => {
    setItems((current) => current.map((item) => ({
      ...item,
      is_wrong_route: item.expected_next_hop_warehouse_id !== targetWarehouseId,
    })));
  }, [targetWarehouseId]);

  const originWarehouseId = dataset === null
    ? null
    : dataset.warehouses.some((warehouse) => warehouse.id === activeWarehouseId)
      ? activeWarehouseId
      : dataset.warehouses[0]?.id ?? null;
  const originWarehouse = dataset?.warehouses.find(
    (warehouse) => warehouse.id === originWarehouseId,
  ) ?? null;
  const selectedVehicle = dataset?.vehicles.find(
    (vehicle) => vehicle.id === vehicleId && vehicle.status === "available",
  ) ?? null;
  const selectedPartner = dataset?.partners.find(
    (partner) => partner.id === partnerId && partner.is_active === 1,
  ) ?? null;
  const maxPayloadKg = transportMode === "vehicle"
    ? selectedVehicle?.max_payload_kg ?? "0"
    : "0";
  const loadSummary = useMemo(
    () => calculateLoadSummary(items, maxPayloadKg),
    [items, maxPayloadKg],
  );
  const isMawbRequired = transportMode === "partner"
    && selectedPartner?.partner_type === "airline_agent";
  const isMawbValid = !isMawbRequired || mawbNumberSchema.safeParse(mawbNumber).success;
  const canConfirm = Boolean(
    dataset
      && items.length > 0
      && receipt
      && originWarehouseId !== null
      && targetWarehouseId !== null
      && targetWarehouseId !== originWarehouseId
      && !loadSummary.is_overloaded
      && (transportMode === "vehicle" ? selectedVehicle : selectedPartner)
      && isMawbValid
      && !isSaving,
  );

  const addScannedCode = useCallback(async (value = scanCode) => {
    if (!dataset || originWarehouseId === null || targetWarehouseId === null) {
      setErrorMessage("Chọn kho xuất và kho nhận hợp lệ trước khi quét.");
      return;
    }
    if (isSaving) return;
    setErrorMessage(null);
    setIsSaving(true);
    try {
      const item = validateScannedItem(
        value,
        originWarehouseId,
        targetWarehouseId,
        dataset,
      );
      if (items.some((current) => current.item_key === item.item_key)) {
        throw new Error("Mã này đã có trong phiếu nháp.");
      }

      let activeReceipt = receipt;
      if (!activeReceipt) {
        const selectedTransportId = transportMode === "vehicle" ? vehicleId : partnerId;
        if (selectedTransportId === null) {
          throw new Error("Chọn phương tiện hoặc đối tác vận chuyển trước khi quét.");
        }
        const note = isMawbRequired && mawbNumber
          ? `MAWB: ${warehouseOutboundLinehaulApi.validateMawbNumber(mawbNumber)}`
          : null;
        activeReceipt = await warehouseOutboundLinehaulApi.createDraft({
          warehouse_id: originWarehouseId,
          target_warehouse_id: targetWarehouseId,
          transport_mode: transportMode,
          vehicle_id: transportMode === "vehicle" ? vehicleId : null,
          partner_id: transportMode === "partner" ? partnerId : null,
          note,
        });
        setReceipt(activeReceipt);
      }

      const updatedReceipt = await warehouseOutboundLinehaulApi.scanReceipt(
        activeReceipt.public_id,
        {
          item_type: item.item_type,
          code: item.code,
        },
      );
      setReceipt(updatedReceipt);
      setItems((current) => [...current, item]);
      setScanCode("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể quét mã.");
    } finally {
      setIsSaving(false);
    }
  }, [
    dataset,
    isMawbRequired,
    isSaving,
    items,
    mawbNumber,
    originWarehouseId,
    partnerId,
    receipt,
    scanCode,
    targetWarehouseId,
    transportMode,
    vehicleId,
  ]);

  const confirmDraft = useCallback(async (): Promise<boolean> => {
    if (!canConfirm || !receipt) {
      setErrorMessage("Kiểm tra kho nhận, phương tiện hoặc đối tác và tải trọng trước khi chốt.");
      return false;
    }
    setIsSaving(true);
    setErrorMessage(null);
    try {
      const confirmedReceipt = await warehouseOutboundLinehaulApi.confirmReceipt(
        receipt.public_id,
        receipt.version,
      );
      setReceipt(confirmedReceipt);
      setConfirmation({
        receipt_code: confirmedReceipt.receipt_code,
        confirmed_at: confirmedReceipt.confirmed_at ?? new Date().toISOString(),
        item_count: confirmedReceipt.total_shipments + confirmedReceipt.total_bags,
        total_weight_gram: confirmedReceipt.total_weight_gram,
      });
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể chốt phiếu.");
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [canConfirm, receipt]);

  const resetDraft = useCallback(() => {
    setItems([]);
    setReceipt(null);
    setConfirmation(null);
    setErrorMessage(null);
    setScanCode("");
  }, []);

  return {
    dataset,
    items,
    receipt,
    originWarehouse,
    originWarehouseId,
    targetWarehouseId,
    setTargetWarehouseId,
    transportMode,
    setTransportMode,
    vehicleId,
    setVehicleId,
    selectedVehicle,
    partnerId,
    setPartnerId,
    selectedPartner,
    mawbNumber,
    setMawbNumber,
    isMawbRequired,
    isMawbValid,
    scanCode,
    setScanCode,
    addScannedCode,
    confirmDraft,
    resetDraft,
    loadSummary,
    canConfirm,
    confirmation,
    errorMessage,
    isLoading,
    isSaving,
  };
}
