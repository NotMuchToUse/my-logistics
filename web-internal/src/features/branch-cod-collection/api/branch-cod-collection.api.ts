import axiosClient from "@/core/api/axiosClient";
import type { ApiPaginationResponse, ApiSuccessResponse } from "@/types/api.types";

export interface CodHoldingItem {
  cod_id: number;
  shipment_id: number;
  shipment_public_id: string;
  tracking_code: string;
  driver_id: number | null;
  branch_id: number | null;
  branch_name: string;
  cod_amount: number;
  status: string;
}

export interface CodHoldingDriver {
  driver_id: number;
  driver_code: string;
  driver_name: string;
  branch_id: number | null;
  holding_amount: number;
  shipment_count: number;
}

export interface CodHoldingsResponse {
  summary: { total_transactions: number; total_holding_amount: number };
  drivers: CodHoldingDriver[];
  items: CodHoldingItem[];
}

export interface CashCollectionApi {
  public_id: string;
  collection_code: string;
  branch_id: number;
  driver_id: number;
  shipment_count: number;
  total_amount: number;
  status: "draft" | "locked" | "cancelled";
  version: number;
  items?: Array<{ cod_id: number; shipment_id: number; tracking_code: string; cod_amount: number }>;
}

export async function getCodHoldings(branchId?: number): Promise<CodHoldingsResponse> {
  const response = await axiosClient.get<ApiSuccessResponse<CodHoldingsResponse>>(
    "/api/v1/finance/cash-collections/driver-holdings",
    branchId ? { params: { branch_id: branchId } } : undefined,
  );
  return response.data.data;
}

export async function getCashCollections(params: Record<string, string | number> = {}): Promise<CashCollectionApi[]> {
  const response = await axiosClient.get<ApiPaginationResponse<CashCollectionApi>>(
    "/api/v1/finance/cash-collections",
    { params: { page: 1, per_page: 100, ...params } },
  );
  return response.data.data;
}

export async function createCashCollection(input: {
  branch_id: number;
  driver_id: number;
  cod_refs: Array<{ cod_id: number; tracking_code?: string }>;
  note?: string;
}): Promise<CashCollectionApi> {
  const response = await axiosClient.post<ApiSuccessResponse<CashCollectionApi>>(
    "/api/v1/finance/cash-collections",
    input,
  );
  return response.data.data;
}

export async function lockCashCollection(publicId: string, version: number): Promise<CashCollectionApi> {
  const response = await axiosClient.post<ApiSuccessResponse<CashCollectionApi>>(
    `/api/v1/finance/cash-collections/${encodeURIComponent(publicId)}/lock`,
    { version },
  );
  return response.data.data;
}

export async function cancelCashCollection(publicId: string, version: number, reason: string): Promise<CashCollectionApi> {
  const response = await axiosClient.post<ApiSuccessResponse<CashCollectionApi>>(
    `/api/v1/finance/cash-collections/${encodeURIComponent(publicId)}/cancel`,
    { version, cancel_reason: reason },
  );
  return response.data.data;
}
