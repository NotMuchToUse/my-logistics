import axiosClient from "@/core/api/axiosClient";
import type { ApiSuccessResponse } from "@/types/api.types";
import { OUTBOUND_DELIVERY_ENDPOINT } from "../constants/warehouse-outbound-delivery.constants";
import {
  confirmOutboundDeliverySchema,
  createOutboundDeliverySchema,
  removeOutboundItemSchema,
  scanOutboundShipmentSchema,
} from "../schemas/warehouse-outbound-delivery.schema";
import type {
  ConfirmOutboundDeliveryPayload,
  CreateOutboundDeliveryPayload,
  OutboundDeliveryBootstrapData,
  OutboundDeliveryReceipt,
  RemoveOutboundDeliveryItemPayload,
  ScanOutboundDeliveryPayload,
} from "../types/warehouse-outbound-delivery.types";

function assertValid<T>(
  result: { success: true; data: T } | { success: false; error: { issues: { message: string }[] } },
): T {
  if (!result.success) {
    throw new Error(result.error.issues[0]?.message ?? "Dữ liệu không hợp lệ.");
  }
  return result.data;
}

export async function fetchOutboundDeliveryBootstrapApi(
  warehouseId?: number | null,
): Promise<ApiSuccessResponse<OutboundDeliveryBootstrapData>> {
  const response = await axiosClient.get<ApiSuccessResponse<OutboundDeliveryBootstrapData>>(
    `${OUTBOUND_DELIVERY_ENDPOINT}/bootstrap`,
    { params: warehouseId ? { warehouse_id: warehouseId } : undefined },
  );
  return response.data;
}

export async function createOutboundDeliveryReceiptApi(
  payload: CreateOutboundDeliveryPayload,
): Promise<ApiSuccessResponse<OutboundDeliveryReceipt>> {
  const parsed = assertValid(createOutboundDeliverySchema.safeParse(payload));
  const response = await axiosClient.post<ApiSuccessResponse<OutboundDeliveryReceipt>>(
    OUTBOUND_DELIVERY_ENDPOINT,
    parsed,
  );
  return response.data;
}

export async function scanOutboundDeliveryShipmentApi(
  receiptPublicId: string,
  payload: ScanOutboundDeliveryPayload,
): Promise<ApiSuccessResponse<OutboundDeliveryReceipt>> {
  const parsed = assertValid(scanOutboundShipmentSchema.safeParse(payload));
  const response = await axiosClient.post<ApiSuccessResponse<OutboundDeliveryReceipt>>(
    `${OUTBOUND_DELIVERY_ENDPOINT}/${encodeURIComponent(receiptPublicId)}/scan`,
    { tracking_code: parsed.tracking_code.toUpperCase() },
  );
  return response.data;
}

export async function removeOutboundDeliveryItemApi(
  receiptPublicId: string,
  payload: RemoveOutboundDeliveryItemPayload,
): Promise<ApiSuccessResponse<OutboundDeliveryReceipt>> {
  const parsed = assertValid(removeOutboundItemSchema.safeParse({
    remove_reason: payload.remove_reason,
  }));
  const response = await axiosClient.post<ApiSuccessResponse<OutboundDeliveryReceipt>>(
    `${OUTBOUND_DELIVERY_ENDPOINT}/${encodeURIComponent(receiptPublicId)}/remove-item`,
    {
      item_id: payload.item_id,
      remove_reason: parsed.remove_reason,
      version: payload.version,
    },
  );
  return response.data;
}

export async function confirmOutboundDeliveryReceiptApi(
  receiptPublicId: string,
  payload: ConfirmOutboundDeliveryPayload,
): Promise<ApiSuccessResponse<OutboundDeliveryReceipt>> {
  const parsed = assertValid(confirmOutboundDeliverySchema.safeParse(payload));
  const response = await axiosClient.post<ApiSuccessResponse<OutboundDeliveryReceipt>>(
    `${OUTBOUND_DELIVERY_ENDPOINT}/${encodeURIComponent(receiptPublicId)}/confirm`,
    parsed,
  );
  return response.data;
}
