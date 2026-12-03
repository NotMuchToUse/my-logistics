import { z } from "zod";
import axiosClient from "@/core/api/axiosClient";
import type { ApiSuccessResponse } from "@/types/api.types";
import {
  mawbNumberSchema,
  outboundScanSchema,
} from "../schemas/warehouse-outbound-linehaul.schema";
import type {
  LoadSummary,
  OutboundLinehaulDataset,
  OutboundScannedItem,
} from "../types/warehouse-outbound-linehaul.types";

const idSchema = z.number().int().positive();
const datasetSchema = z.object({
  warehouses: z.array(z.object({
    id: idSchema,
    code: z.string(),
    name: z.string(),
  })),
  vehicles: z.array(z.object({
    id: idSchema,
    plate_number: z.string(),
    vehicle_type: z.string(),
    max_payload_kg: z.string(),
    status: z.string(),
  })),
  partners: z.array(z.object({
    id: idSchema,
    code: z.string(),
    name: z.string(),
    partner_type: z.enum(["linehaul_carrier", "airline_agent", "lastmile_3pl"]),
    is_active: z.number(),
  })),
  shipments: z.array(z.object({
    tracking_code: z.string(),
    status: z.string(),
    current_warehouse_id: z.number().int().nonnegative().nullable().transform((v) => v ?? 0),
    destination_branch_id: z.number().int().nonnegative().nullable().transform((v) => v ?? 0),
    chargeable_weight_gram: z.number().int().nonnegative(),
  })),
  sealed_bags: z.array(z.object({
    seal_number: z.string(),
    origin_warehouse_id: idSchema,
    destination_warehouse_id: idSchema,
    chargeable_weight_gram: z.number().int().nonnegative(),
    is_sealed: z.boolean(),
  })),
  routing_rules: z.array(z.object({
    origin_warehouse_id: idSchema,
    destination_branch_id: z.number().int().nonnegative().nullable().transform((v) => v ?? 0),
    next_hop_warehouse_id: idSchema,
    is_active: z.number(),
  })),
}) satisfies z.ZodType<OutboundLinehaulDataset>;

const receiptSchema = z.object({
  public_id: z.string().min(1),
  receipt_code: z.string().min(1),
  version: z.number().int().positive(),
  total_shipments: z.number().int().nonnegative(),
  total_bags: z.number().int().nonnegative(),
  total_weight_gram: z.number().int().nonnegative(),
  confirmed_at: z.string().nullable(),
});

export type OutboundLinehaulReceipt = z.infer<typeof receiptSchema>;

export interface CreateOutboundLinehaulPayload {
  warehouse_id: number;
  target_warehouse_id: number;
  transport_mode: "vehicle" | "partner";
  vehicle_id: number | null;
  partner_id: number | null;
  note: string | null;
}

export function calculateLoadSummary(
  items: readonly OutboundScannedItem[],
  maxPayloadKg: string,
): LoadSummary {
  const totalWeight = items.reduce(
    (total, item) => total + item.chargeable_weight_gram,
    0,
  );
  const maxPayload = Math.round(Number(maxPayloadKg) * 1000);
  const loadPercentage = maxPayload > 0
    ? Math.round((totalWeight / maxPayload) * 100)
    : 0;

  return {
    total_weight_gram: totalWeight,
    max_payload_gram: maxPayload,
    load_percentage: loadPercentage,
    is_overloaded: maxPayload > 0 && totalWeight > maxPayload,
  };
}

export const warehouseOutboundLinehaulApi = {
  async readDataset(): Promise<ApiSuccessResponse<OutboundLinehaulDataset>> {
    const response = await axiosClient.get<ApiSuccessResponse<unknown>>(
      "/api/v1/warehouse/outbound-linehaul/dataset",
    );
    return {
      ...response.data,
      data: datasetSchema.parse(response.data.data),
    };
  },

  async createDraft(
    payload: CreateOutboundLinehaulPayload,
  ): Promise<OutboundLinehaulReceipt> {
    const response = await axiosClient.post<ApiSuccessResponse<unknown>>(
      "/api/v1/warehouse/outbound-linehaul",
      { ...payload, items: [] },
    );
    return receiptSchema.parse(response.data.data);
  },

  async scanReceipt(
    publicId: string,
    item: { item_type: "shipment" | "sealed_bag"; code: string },
  ): Promise<OutboundLinehaulReceipt> {
    const response = await axiosClient.post<ApiSuccessResponse<unknown>>(
      `/api/v1/warehouse/outbound-linehaul/${encodeURIComponent(publicId)}/scan`,
      { items: [item] },
    );
    return receiptSchema.parse(response.data.data);
  },

  async confirmReceipt(
    publicId: string,
    version: number,
  ): Promise<OutboundLinehaulReceipt> {
    const response = await axiosClient.post<ApiSuccessResponse<unknown>>(
      `/api/v1/warehouse/outbound-linehaul/${encodeURIComponent(publicId)}/confirm`,
      { version },
    );
    return receiptSchema.parse(response.data.data);
  },

  validateScanCode(value: string): string {
    return outboundScanSchema.parse(value);
  },

  validateMawbNumber(value: string): string {
    return mawbNumberSchema.parse(value);
  },
};

export function validateScannedItem(
  rawCode: string,
  originWarehouseId: number,
  targetWarehouseId: number,
  dataset: OutboundLinehaulDataset,
): OutboundScannedItem {
  const code = warehouseOutboundLinehaulApi.validateScanCode(rawCode);
  if (originWarehouseId === targetWarehouseId) {
    throw new Error("Kho nhận phải khác kho xuất hiện tại.");
  }

  const shipment = dataset.shipments.find(
    (item) => item.tracking_code === code,
  );
  if (shipment) {
    if (shipment.current_warehouse_id !== originWarehouseId) {
      throw new Error("Vận đơn không thuộc kho xuất hiện tại.");
    }
    if (!["in_warehouse", "bagged"].includes(shipment.status)) {
      throw new Error("Trạng thái vận đơn không cho phép xuất trung chuyển.");
    }

    const routingRule = dataset.routing_rules.find(
      (rule) => rule.is_active === 1
        && rule.origin_warehouse_id === originWarehouseId
        && rule.destination_branch_id === shipment.destination_branch_id,
    );
    const expectedNextHop = routingRule?.next_hop_warehouse_id ?? null;

    return {
      item_key: `shipment:${shipment.tracking_code}`,
      item_type: "shipment",
      code: shipment.tracking_code,
      status: shipment.status,
      chargeable_weight_gram: shipment.chargeable_weight_gram,
      expected_next_hop_warehouse_id: expectedNextHop,
      is_wrong_route: expectedNextHop !== targetWarehouseId,
      scanned_at: new Date().toISOString(),
    };
  }

  const bag = dataset.sealed_bags.find((item) => item.seal_number === code);
  if (bag) {
    if (bag.origin_warehouse_id !== originWarehouseId) {
      throw new Error("Túi Seal không thuộc kho xuất hiện tại.");
    }
    if (!bag.is_sealed) {
      throw new Error("Chỉ được xuất túi đã niêm phong.");
    }
    return {
      item_key: `sealed_bag:${bag.seal_number}`,
      item_type: "sealed_bag",
      code: bag.seal_number,
      status: "sealed",
      chargeable_weight_gram: bag.chargeable_weight_gram,
      expected_next_hop_warehouse_id: bag.destination_warehouse_id,
      is_wrong_route: bag.destination_warehouse_id !== targetWarehouseId,
      scanned_at: new Date().toISOString(),
    };
  }

  throw new Error("Không tìm thấy mã vận đơn hoặc túi Seal trong kho hiện tại.");
}
