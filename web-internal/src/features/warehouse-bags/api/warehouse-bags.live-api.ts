import axiosClient from "@/core/api/axiosClient";
import type { ApiPaginationResponse, ApiSuccessResponse } from "@/types/api.types";

export type WarehouseBagStatus = "open" | "sealed" | "in_transit" | "opened" | "cancelled";

export interface WarehouseBag {
  public_id: string;
  bag_code: string;
  seal_number: string;
  origin_warehouse_id: number;
  origin_warehouse_name: string | null;
  destination_warehouse_id: number;
  destination_warehouse_name: string | null;
  shipment_count: number;
  total_weight_gram: number;
  status: WarehouseBagStatus;
  version: number;
  created_at: string | null;
  sealed_at?: string | null;
  opened_at?: string | null;
  items?: WarehouseBagItem[];
}

export interface WarehouseBagItem {
  id: number;
  shipment_id: number;
  shipment_public_id: string;
  tracking_code: string;
  shipment_status: string;
  chargeable_weight_gram: number;
  parcel_count: number;
  scanned_in_at: string | null;
}

export interface BagWarehouseOption {
  id: number;
  public_id: string;
  code: string;
  name: string;
  branch_id: number;
}

export interface ShipmentBagLookup {
  public_id: string;
  tracking_code: string;
  status: string;
  chargeable_weight_gram: number;
  parcel_count: number;
}

interface BagListFilters {
  origin_warehouse_id?: number;
  destination_warehouse_id?: number;
  bag_code?: string;
  seal_number?: string;
}

export async function listBagWarehouses(): Promise<BagWarehouseOption[]> {
  const response = await axiosClient.get<ApiPaginationResponse<BagWarehouseOption>>(
    "/api/v1/warehouses",
    { params: { page: 1, per_page: 100 } },
  );
  return response.data.data;
}

export async function listWarehouseBags(
  filters: BagListFilters = {},
): Promise<ApiPaginationResponse<WarehouseBag>> {
  const response = await axiosClient.get<ApiPaginationResponse<WarehouseBag>>(
    "/api/v1/warehouse/bags",
    { params: { page: 1, per_page: 100, ...filters } },
  );
  return response.data;
}

export async function getWarehouseBag(publicId: string): Promise<WarehouseBag> {
  const response = await axiosClient.get<ApiSuccessResponse<WarehouseBag>>(
    `/api/v1/warehouse/bags/${encodeURIComponent(publicId)}`,
  );
  return response.data.data;
}

export async function findWarehouseBag(filters: BagListFilters): Promise<WarehouseBag> {
  const page = await listWarehouseBags(filters);
  const bag = page.data[0];
  if (!bag) throw new Error("Không tìm thấy túi hàng trong phạm vi được cấp.");
  return getWarehouseBag(bag.public_id);
}

export async function createWarehouseBag(input: {
  origin_warehouse_id: number;
  destination_warehouse_id: number;
  seal_number?: string;
}): Promise<WarehouseBag> {
  const response = await axiosClient.post<ApiSuccessResponse<WarehouseBag>>(
    "/api/v1/warehouse/bags",
    {
      ...input,
      strict_routing: false,
      tracking_codes: [],
    },
  );
  return response.data.data;
}

export async function addShipmentToWarehouseBag(
  publicId: string,
  trackingCode: string,
): Promise<WarehouseBag> {
  const response = await axiosClient.post<ApiSuccessResponse<WarehouseBag>>(
    `/api/v1/warehouse/bags/${encodeURIComponent(publicId)}/items`,
    { tracking_codes: [trackingCode.trim().toUpperCase()], strict_routing: false },
  );
  return response.data.data;
}

export async function sealWarehouseBag(bag: WarehouseBag): Promise<WarehouseBag> {
  const response = await axiosClient.post<ApiSuccessResponse<WarehouseBag>>(
    `/api/v1/warehouse/bags/${encodeURIComponent(bag.public_id)}/seal`,
    { seal_number: bag.seal_number, version: bag.version },
  );
  return response.data.data;
}

export async function openWarehouseBag(
  bag: WarehouseBag,
  warehouseId: number,
): Promise<WarehouseBag> {
  const response = await axiosClient.post<ApiSuccessResponse<WarehouseBag>>(
    `/api/v1/warehouse/bags/${encodeURIComponent(bag.public_id)}/open`,
    { warehouse_id: warehouseId, seal_number: bag.seal_number, version: bag.version },
  );
  return response.data.data;
}

export async function findShipmentForBag(trackingCode: string): Promise<ShipmentBagLookup> {
  const response = await axiosClient.get<ApiSuccessResponse<ShipmentBagLookup>>(
    `/api/v1/shipments/${encodeURIComponent(trackingCode.trim().toUpperCase())}`,
  );
  return response.data.data;
}
