import axiosClient from "@/core/api/axiosClient";
import type {
  ApiPaginationResponse,
  ApiSuccessResponse,
} from "@/types/api.types";
import type { WarehouseInboundType } from "../types/warehouse-inbound.types";

export interface WarehouseInboundReceiptItem {
  id: number;
  shipment_id: number | null;
  tracking_code: string;
  inbound_source_type: WarehouseInboundType;
  scanned_at: string;
  status: string;
  shipment_status?: string;
  is_wrong_route?: boolean | number;
}

export interface WarehouseInboundReceipt {
  id: number;
  public_id: string;
  receipt_code: string;
  warehouse_id: number;
  warehouse_code: string;
  status: "draft" | "confirmed" | "unlocked" | "handed_over" | "cancelled";
  version: number;
  total_shipments: number;
  total_weight_gram: number;
  created_at: string;
  confirmed_at: string | null;
  items: WarehouseInboundReceiptItem[];
  wrong_route_count?: number;
}

interface ScanPayload {
  tracking_code: string;
  inbound_source_type: WarehouseInboundType;
}

const endpoint = "/api/v1/warehouse/receipts";

function normalizeReceipt(raw: WarehouseInboundReceipt): WarehouseInboundReceipt {
  const rawItems = Array.isArray(raw?.items) ? raw.items : [];
  return {
    ...raw,
    items: rawItems.map((item) => ({
      ...item,
      status: item.shipment_status ?? item.status ?? "in_warehouse",
    })),
  };
}

export async function findOpenInboundReceipt(
  warehouse_id: number,
): Promise<WarehouseInboundReceipt | null> {
  const response = await axiosClient.get<ApiPaginationResponse<WarehouseInboundReceipt>>(
    endpoint,
    {
      params: {
        receipt_type: "inbound",
        status: "draft",
        warehouse_id,
        page: 1,
        per_page: 20,
      },
    },
  );
  const rows = Array.isArray(response.data?.data) ? response.data.data : [];
  const draft = rows[0] ?? null;
  if (!draft) return null;

  const detail = await axiosClient.get<ApiSuccessResponse<WarehouseInboundReceipt>>(
    `${endpoint}/${encodeURIComponent(draft.public_id)}`,
  );
  return normalizeReceipt(detail.data.data);
}

export async function createInboundReceipt(
  warehouse_id: number,
  item: ScanPayload,
): Promise<WarehouseInboundReceipt> {
  const response = await axiosClient.post<ApiSuccessResponse<WarehouseInboundReceipt>>(
    endpoint,
    {
      warehouse_id,
      inbound_source_type: item.inbound_source_type,
      items: [item],
    },
  );
  return normalizeReceipt(response.data.data);
}

export async function scanInboundReceipt(
  public_id: string,
  item: ScanPayload,
): Promise<WarehouseInboundReceipt> {
  const response = await axiosClient.post<ApiSuccessResponse<WarehouseInboundReceipt>>(
    `${endpoint}/${encodeURIComponent(public_id)}/scan`,
    {
      inbound_source_type: item.inbound_source_type,
      tracking_code: item.tracking_code,
    },
  );
  return normalizeReceipt(response.data.data);
}

export async function confirmInboundReceipt(
  public_id: string,
  version: number,
): Promise<WarehouseInboundReceipt> {
  const response = await axiosClient.post<ApiSuccessResponse<WarehouseInboundReceipt>>(
    `${endpoint}/${encodeURIComponent(public_id)}/confirm`,
    { version },
  );
  return normalizeReceipt(response.data.data);
}