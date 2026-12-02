import axiosClient from "@/core/api/axiosClient";
import type {
  ApiPaginationResponse,
  ApiSuccessResponse,
} from "@/types/api.types";
import type {
  AssignDriverInput,
  BranchOption,
  CancelPickupInput,
  CreatePickupRequestInput,
  DriverOption,
  GeoOption,
  PickupDispatchFilters,
  PickupRequestItem,
} from "../types/pickup-dispatch.types";

function normalizePickupItem(
  raw: PickupRequestItem & {
    assigned_driver?: {
      id: number;
      full_name?: string | null;
      phone_masked?: string | null;
    } | null;
  },
): PickupRequestItem {
  return {
    ...raw,
    assigned_driver_id:
      raw.assigned_driver_id ?? raw.assigned_driver?.id ?? null,
    assigned_driver_name:
      raw.assigned_driver_name ?? raw.assigned_driver?.full_name ?? null,
    assigned_driver_phone_masked:
      raw.assigned_driver_phone_masked ??
      raw.assigned_driver?.phone_masked ??
      null,
  };
}

export function getPickupRequests(
  filters: PickupDispatchFilters,
): Promise<PickupRequestItem[]> {
  const params: Record<string, string | number> = {
    page: 1,
    per_page: 100,
  };
  if (filters.branch_id) {
    params.branch_id = filters.branch_id;
  }
  if (filters.status && filters.status !== "all") {
    params.status = filters.status;
  }
  if (filters.search && filters.search.trim() !== "") {
    params.search = filters.search.trim();
  }

  return axiosClient
    .get<ApiPaginationResponse<PickupRequestItem>>("/api/v1/pickup-requests", {
      params,
    })
    .then((response) => response.data.data.map(normalizePickupItem));
}

export async function createPickupRequest(
  input: CreatePickupRequestInput,
): Promise<PickupRequestItem> {
  const response = await axiosClient.post<ApiSuccessResponse<PickupRequestItem>>(
    "/api/v1/pickup-requests",
    input,
    { headers: { "X-Branch-Id": String(input.branch_id) } },
  );
  return normalizePickupItem(response.data.data);
}

export async function assignPickupDriver(
  publicId: string,
  input: AssignDriverInput,
): Promise<PickupRequestItem> {
  const response = await axiosClient.patch<ApiSuccessResponse<PickupRequestItem>>(
    `/api/v1/pickup-requests/${encodeURIComponent(publicId)}/assign`,
    input,
  );
  return normalizePickupItem(response.data.data);
}

export async function cancelPickupRequest(
  publicId: string,
  input: CancelPickupInput,
): Promise<PickupRequestItem> {
  const response = await axiosClient.post<ApiSuccessResponse<PickupRequestItem>>(
    `/api/v1/pickup-requests/${encodeURIComponent(publicId)}/cancel`,
    input,
  );
  return normalizePickupItem(response.data.data);
}

export function getBranchDrivers(branchId: number): Promise<DriverOption[]> {
  return axiosClient
    .get<ApiSuccessResponse<DriverOption[]>>(
      "/api/v1/pickup-requests/drivers/available",
      { headers: { "X-Branch-Id": String(branchId) } },
    )
    .then((response) => response.data.data);
}

export async function getBranchOptions(): Promise<BranchOption[]> {
  const response = await axiosClient.get<
    ApiSuccessResponse<
      Array<{
        id: number;
        public_id: string;
        code: string;
        name: string;
        province_id: number;
        district_id: number;
      }>
    >
  >("/api/v1/public/branches");
  return response.data.data.map((branch) => ({
    id: branch.id,
    code: branch.code,
    name: branch.name,
    province_id: branch.province_id,
    district_id: branch.district_id,
  }));
}

export function getProvinceOptions(): Promise<GeoOption[]> {
  return axiosClient
    .get<ApiSuccessResponse<GeoOption[]>>("/api/v1/public/provinces")
    .then((response) => response.data.data);
}

export function getDistrictOptions(provinceId: number): Promise<GeoOption[]> {
  return axiosClient
    .get<ApiSuccessResponse<GeoOption[]>>("/api/v1/public/districts", {
      params: { province_id: provinceId },
    })
    .then((response) => response.data.data);
}

export function getWardOptions(districtId: number): Promise<GeoOption[]> {
  return axiosClient
    .get<ApiSuccessResponse<GeoOption[]>>("/api/v1/public/wards", {
      params: { district_id: districtId },
    })
    .then((response) => response.data.data);
}