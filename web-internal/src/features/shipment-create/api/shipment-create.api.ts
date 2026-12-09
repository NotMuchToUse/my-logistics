import { z } from "zod";
import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import geographyMock from "@/mocks/shipment-create.mock.json";
import catalogMock from "@/mocks/masterData.mock.json";
import {
  createMockShipment,
  getMockFreightPaymentStatus,
  type MockShipmentCreateResult,
} from "./shipment-create.mock";
import type { ShipmentDraft } from "../schemas/shipment-create.schema";

const optionSchema = z.object({ id: z.number().int().positive(), name: z.string(), is_active: z.number().optional() });
const listSchema = z.object({
  success: z.literal(true),
  data: z.array(optionSchema),
  meta: z.object({ pagination: z.object({ page: z.number().int().positive(), total_pages: z.number().int().nonnegative() }) }),
});
export type CatalogOption = z.infer<typeof optionSchema>;
export type CatalogResource = "provinces" | "districts" | "wards" | "service-types" | "value-added-services" | "cargo-categories";

export async function fetchOptions(resource: CatalogResource, parentId: number | null, signal: AbortSignal): Promise<CatalogOption[]> {
  if (USE_MOCK || resource === "cargo-categories") {
    switch (resource) {
      case "provinces": return geographyMock.data.provinces;
      case "districts": return geographyMock.data.districts.filter((row) => row.province_id === parentId);
      case "wards": return geographyMock.data.wards.filter((row) => row.district_id === parentId);
      case "service-types": return catalogMock.success_response.data.service_types;
      case "value-added-services": return catalogMock.success_response.data.value_added_services;
      case "cargo-categories": return catalogMock.success_response.data.cargo_categories;
    }
  }
  const geographic = resource === "provinces" || resource === "districts" || resource === "wards";
  const rows: CatalogOption[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const response = await axiosClient.get<unknown>(`/api/v1/${geographic ? "public" : "master-data"}/${resource}`, {
      signal,
      params: {
        page,
        per_page: 100,
        ...(resource === "districts" ? { province_id: parentId } : {}),
        ...(resource === "wards" ? { province_id: parentId } : {}),
      },
    });
    const envelope = listSchema.parse(response.data);
    if (envelope.meta.pagination.page !== page) throw new Error("Phân trang danh mục không hợp lệ.");
    rows.push(...envelope.data.filter((row) => row.is_active !== 0));
    totalPages = envelope.meta.pagination.total_pages;
    page += 1;
  } while (page <= totalPages);
  return rows;
}

export async function createShipment(
  draft: ShipmentDraft,
  confirmedAtCounter: boolean,
): Promise<MockShipmentCreateResult> {
  if (USE_MOCK) {
    return createMockShipment(draft.paymentMethod, confirmedAtCounter);
  }
  const branchId = useBranchScopeStore.getState().activeBranchId ?? 26;
  const response = await axiosClient.post<{ success: true; data: Record<string, unknown> }>(
    "/api/v1/shipments",
    {
      sender_name: draft.sender.name,
      sender_phone: draft.sender.phone,
      sender_address: draft.sender.addressDetail,
      sender_province_id: draft.sender.provinceId,
      sender_district_id: draft.sender.districtId > 0 ? draft.sender.districtId : null,
      sender_ward_id: draft.sender.wardId,
      recipient_name: draft.receiver.name,
      recipient_phone: draft.receiver.phone,
      recipient_address: draft.receiver.addressDetail,
      recipient_province_id: draft.receiver.provinceId,
      recipient_district_id: draft.receiver.districtId > 0 ? draft.receiver.districtId : null,
      recipient_ward_id: draft.receiver.wardId,
      destination_branch_id: branchId,
      service_type_id: draft.serviceTypeId,
      cargo_category_id: draft.cargoCategoryId,
      payment_method: draft.paymentMethod,
      cod_amount: draft.codAmount || "0",
      declared_value: draft.declaredValue || "0",
      creation_mode: confirmedAtCounter ? "counter_dropoff" : "driver_pickup",
      parcels: draft.parcels.map((parcel) => ({
        actual_weight_gram: Math.max(1, Math.round(Number(parcel.actualWeightGram) || 0)),
        length_cm: String(Number(parcel.lengthCm) || 1),
        width_cm: String(Number(parcel.widthCm) || 1),
        height_cm: String(Number(parcel.heightCm) || 1),
        description: null,
      })),
      vas_ids: draft.selectedVasIds,
      surcharge_ids: [],
    },
  );
  const created = response.data.data ?? {};
  return {
    mockPublicId: String(created.public_id ?? created.tracking_code ?? ""),
    createdAt: String(created.created_at ?? new Date().toISOString()),
    freightPaymentStatus: getMockFreightPaymentStatus(draft.paymentMethod, confirmedAtCounter),
  };
}