import { z } from "zod";
import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import {
  fetchVnProvincesV2,
  fetchVnWardsByProvinceV2,
  type VnRegion,
} from "@/shared/services/vnProvincesApi";
import catalogMock from "@/mocks/masterData.mock.json";
import {
  createMockShipment,
  getMockFreightPaymentStatus,
  type MockFreightPaymentStatus,
  type MockShipmentCreateResult,
} from "./shipment-create.mock";
import type { ShipmentDraft } from "../schemas/shipment-create.schema";
const optionSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  region: z.string().optional(),
  is_active: z.number().optional(),
});
const listSchema = z.object({
  success: z.literal(true),
  data: z.array(optionSchema),
  meta: z.object({ pagination: z.object({ page: z.number().int().positive(), total_pages: z.number().int().nonnegative() }) }),
});
export type CatalogOption = z.infer<typeof optionSchema>;
export type CatalogResource = "provinces" | "districts" | "wards" | "service-types" | "value-added-services" | "cargo-categories";
export interface LiveProvince {
  id: number;
  code: string;
  name: string;
  region: VnRegion;
}
export interface LiveWeightRule {
  id: number;
  service_type_id: number;
  divisor: number;
  min_chargeable_gram: number;
  effective_from: string;
  effective_to: string | null;
}
export interface LivePricingTariff {
  id: number;
  service_type_id: number;
  zone_type: "intra_province" | "intra_region" | "inter_region_near" | "inter_region_far";
  min_weight_gram: number;
  max_weight_gram: number;
  base_price: number;
  step_weight_gram: number;
  step_price: number;
  effective_from: string;
  effective_to: string | null;
}
export interface LiveSurcharge {
  id: number;
  code: string;
  name: string;
  fee_type: "fixed" | "percentage";
  fee_value: number;
  is_auto_applied: boolean;
}
export interface LiveVasItem {
  id: number;
  code: string;
  name: string;
  fee_type: "fixed" | "percentage";
  fee_value: number;
  min_fee: number;
  max_fee: number | null;
}
export interface LivePricingCatalog {
  provinces: LiveProvince[];
  weightRules: LiveWeightRule[];
  tariffs: LivePricingTariff[];
  surcharges: LiveSurcharge[];
  vasList: LiveVasItem[];
}
export type ZoneTypeCode = "intra_province" | "intra_region" | "inter_region_near" | "inter_region_far";
export const ZONE_TYPE_LABELS: Record<ZoneTypeCode, string> = {
  intra_province: "Nội tỉnh",
  intra_region: "Nội vùng",
  inter_region_near: "Liên vùng gần",
  inter_region_far: "Liên vùng xa",
};
export interface LiveShipmentQuote {
  zoneType: ZoneTypeCode;
  zoneLabel: string;
  routeLabel: string;
  actualWeightGram: number;
  volumetricWeightGram: number;
  chargeableWeightGram: number;
  baseFreight: number;
  surcharges: Array<{ code: string; name: string; amount: number }>;
  valueAddedServices: Array<{ code: string; name: string; amount: number }>;
  vat: number;
  totalFreight: number;
  codAmount: number;
}
async function fetchPaginatedResource<T extends Record<string, unknown>>(
  endpoint: string,
  signal?: AbortSignal,
  extraParams: Record<string, unknown> = {},
): Promise<T[]> {
  const rows: T[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const response = await axiosClient.get<{
      success: boolean;
      data: T[];
      meta?: { pagination?: { page: number; total_pages: number } };
    }>(endpoint, {
      signal,
      params: { page, per_page: 100, ...extraParams },
    });
    const data = Array.isArray(response.data?.data) ? response.data.data : [];
    rows.push(...data.filter((row) => row.is_active !== 0 && row.is_active !== false));
    totalPages = response.data?.meta?.pagination?.total_pages ?? 1;
    page += 1;
  } while (page <= totalPages);
  return rows;
}
export async function fetchOptions(resource: CatalogResource, parentId: number | null, signal: AbortSignal): Promise<CatalogOption[]> {
  if (resource === "provinces") {
    if (USE_MOCK) {
      const provinces = await fetchVnProvincesV2(signal);
      return provinces.map((p) => ({
        id: p.id,
        name: p.name,
        region: p.region,
        is_active: 1,
      }));
    }
    const rows = await fetchPaginatedResource<Record<string, unknown>>(
      "/api/v1/public/provinces",
      signal,
    );
    return rows.map((p) => ({
      id: Number(p.id),
      name: String(p.name ?? ""),
      region: p.region ? String(p.region) : undefined,
      is_active: Number(p.is_active ?? 1),
    }));
  }
  if (resource === "districts") {
    return [];
  }
  if (resource === "wards") {
    if (!parentId || parentId <= 0) {
      return [];
    }
    if (USE_MOCK) {
      const wards = await fetchVnWardsByProvinceV2(parentId, signal);
      return wards.map((w) => ({
        id: w.id,
        name: w.name,
        is_active: 1,
      }));
    }
    const rows = await fetchPaginatedResource<Record<string, unknown>>(
      "/api/v1/public/wards",
      signal,
      { province_id: parentId },
    );
    return rows.map((w) => ({
      id: Number(w.id),
      name: String(w.name ?? ""),
      is_active: Number(w.is_active ?? 1),
    }));
  }
  if (USE_MOCK || resource === "cargo-categories") {
    switch (resource) {
      case "service-types": return catalogMock.success_response.data.service_types;
      case "value-added-services": return catalogMock.success_response.data.value_added_services;
      case "cargo-categories": return catalogMock.success_response.data.cargo_categories;
    }
  }
  const rows: CatalogOption[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const response = await axiosClient.get<unknown>(`/api/v1/master-data/${resource}`, {
      signal,
      params: { page, per_page: 100 },
    });
    const envelope = listSchema.parse(response.data);
    if (envelope.meta.pagination.page !== page) throw new Error("Phân trang danh mục không hợp lệ.");
    rows.push(...envelope.data.filter((row) => row.is_active !== 0));
    totalPages = envelope.meta.pagination.total_pages;
    page += 1;
  } while (page <= totalPages);
  return rows;
}
export async function fetchLivePricingCatalog(signal?: AbortSignal): Promise<LivePricingCatalog> {
  if (USE_MOCK) {
    const vnProvinces = await fetchVnProvincesV2(signal);
    const provinces: LiveProvince[] = vnProvinces.map((p) => ({
      id: p.id,
      code: String(p.code),
      name: p.name,
      region: p.region,
    }));
    const mockData = catalogMock.success_response.data;
    return {
      provinces,
      weightRules: mockData.weight_conversion_rules.map((r) => ({
        ...r,
        effective_from: "2020-01-01",
        effective_to: null,
      })),
      tariffs: mockData.pricing_tariffs.map((t) => ({
        ...t,
        zone_type: t.zone_type as ZoneTypeCode,
        effective_from: "2020-01-01",
        effective_to: null,
      })),
      surcharges: mockData.surcharges.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        fee_type: s.fee_type as "fixed" | "percentage",
        fee_value: Number(s.fee_value),
        is_auto_applied: Boolean(s.is_auto_applied),
      })),
      vasList: mockData.value_added_services.map((v) => ({
        id: v.id,
        code: v.code,
        name: v.name,
        fee_type: v.fee_type as "fixed" | "percentage",
        fee_value: Number(v.fee_value),
        min_fee: 0,
        max_fee: null,
      })),
    };
  }
  const [provincesRaw, rulesRaw, tariffsRaw, surchargesRaw, vasRaw] = await Promise.all([
    fetchPaginatedResource<Record<string, unknown>>("/api/v1/public/provinces", signal),
    fetchPaginatedResource<Record<string, unknown>>("/api/v1/master-data/weight-conversion-rules", signal),
    fetchPaginatedResource<Record<string, unknown>>("/api/v1/master-data/pricing-tariffs", signal),
    fetchPaginatedResource<Record<string, unknown>>("/api/v1/master-data/surcharges", signal),
    fetchPaginatedResource<Record<string, unknown>>("/api/v1/master-data/value-added-services", signal),
  ]);
  const provinces: LiveProvince[] = provincesRaw.map((p) => ({
    id: Number(p.id),
    code: String(p.code ?? ""),
    name: String(p.name ?? ""),
    region: String(p.region ?? "south") as VnRegion,
  }));
  return {
    provinces,
    weightRules: rulesRaw.map((r) => ({
      id: Number(r.id),
      service_type_id: Number(r.service_type_id),
      divisor: Number(r.divisor),
      min_chargeable_gram: Number(r.min_chargeable_gram ?? 0),
      effective_from: String(r.effective_from ?? "2020-01-01"),
      effective_to: r.effective_to ? String(r.effective_to) : null,
    })),
    tariffs: tariffsRaw.map((t) => ({
      id: Number(t.id),
      service_type_id: Number(t.service_type_id),
      zone_type: String(t.zone_type) as ZoneTypeCode,
      min_weight_gram: Number(t.min_weight_gram),
      max_weight_gram: Number(t.max_weight_gram),
      base_price: Number(t.base_price),
      step_weight_gram: Number(t.step_weight_gram),
      step_price: Number(t.step_price),
      effective_from: String(t.effective_from ?? "2020-01-01"),
      effective_to: t.effective_to ? String(t.effective_to) : null,
    })),
    surcharges: surchargesRaw.map((s) => ({
      id: Number(s.id),
      code: String(s.code ?? ""),
      name: String(s.name ?? ""),
      fee_type: String(s.fee_type) === "percentage" ? "percentage" : "fixed",
      fee_value: Number(s.fee_value ?? 0),
      is_auto_applied: s.is_auto_applied === 1 || s.is_auto_applied === true,
    })),
    vasList: vasRaw.map((v) => ({
      id: Number(v.id),
      code: String(v.code ?? ""),
      name: String(v.name ?? ""),
      fee_type: String(v.fee_type) === "percentage" ? "percentage" : "fixed",
      fee_value: Number(v.fee_value ?? 0),
      min_fee: Number(v.min_fee ?? 0),
      max_fee: v.max_fee !== null && v.max_fee !== undefined ? Number(v.max_fee) : null,
    })),
  };
}
function determineZoneType(sender: LiveProvince, receiver: LiveProvince): ZoneTypeCode {
  if (sender.id === receiver.id) {
    return "intra_province";
  }
  if (sender.region === receiver.region) {
    return "intra_region";
  }
  const pair = [sender.region, receiver.region].sort();
  return pair[0] === "north" && pair[1] === "south" ? "inter_region_far" : "inter_region_near";
}
function roundMoneyVnd(value: number): number {
  return Math.round(value * 100) / 100;
}
export function calculateLiveShipmentQuote(
  draft: ShipmentDraft,
  catalog: LivePricingCatalog | null,
): { quote: LiveShipmentQuote | null; reason: string | null } {
  if (!catalog) {
    return { quote: null, reason: "Đang tải dữ liệu bảng giá và quy tắc cước..." };
  }
  if (draft.sender.provinceId <= 0 || draft.receiver.provinceId <= 0) {
    return { quote: null, reason: "Chọn Tỉnh/Thành phố gửi và nhận để xác định tuyến vận chuyển." };
  }
  const senderProvince = catalog.provinces.find((p) => p.id === draft.sender.provinceId);
  const receiverProvince = catalog.provinces.find((p) => p.id === draft.receiver.provinceId);
  if (!senderProvince || !receiverProvince) {
    return { quote: null, reason: "Không tìm thấy thông tin địa giới tỉnh/thành đã chọn." };
  }
  const zoneType = determineZoneType(senderProvince, receiverProvince);
  const zoneLabel = ZONE_TYPE_LABELS[zoneType];
  const routeLabel = `${senderProvince.name} → ${receiverProvince.name} (${zoneLabel})`;
  if (draft.serviceTypeId <= 0) {
    return { quote: null, reason: `Tuyến ${routeLabel}. Vui lòng chọn dịch vụ chính để tính cước.` };
  }
  const today = new Date().toISOString().slice(0, 10);
  const activeRules = catalog.weightRules
    .filter(
      (r) =>
        r.service_type_id === draft.serviceTypeId &&
        r.effective_from <= today &&
        (!r.effective_to || r.effective_to >= today),
    )
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from) || b.id - a.id);
  const rule = activeRules[0];
  if (!rule || rule.divisor <= 0) {
    return { quote: null, reason: "Chưa cấu hình quy tắc quy đổi trọng lượng cho dịch vụ này." };
  }
  if (draft.parcels.length === 0) {
    return { quote: null, reason: "Vui lòng thêm ít nhất 1 kiện hàng." };
  }
  let actualWeightGram = 0;
  let volumetricWeightGram = 0;
  let chargeableWeightGram = 0;
  for (const parcel of draft.parcels) {
    if (
      !Number.isFinite(parcel.lengthCm) ||
      !Number.isFinite(parcel.widthCm) ||
      !Number.isFinite(parcel.heightCm) ||
      !Number.isFinite(parcel.actualWeightGram) ||
      parcel.lengthCm <= 0 ||
      parcel.widthCm <= 0 ||
      parcel.heightCm <= 0 ||
      parcel.actualWeightGram <= 0
    ) {
      return { quote: null, reason: "Nhập đầy đủ kích thước và trọng lượng hợp lệ cho các kiện hàng." };
    }
    const vol = Math.ceil((parcel.lengthCm * parcel.widthCm * parcel.heightCm * 1000) / rule.divisor);
    const chg = Math.max(parcel.actualWeightGram, vol, rule.min_chargeable_gram);
    actualWeightGram += parcel.actualWeightGram;
    volumetricWeightGram += vol;
    chargeableWeightGram += chg;
  }
  const matchingTariffs = catalog.tariffs
    .filter(
      (t) =>
        t.service_type_id === draft.serviceTypeId &&
        t.zone_type === zoneType &&
        t.min_weight_gram <= chargeableWeightGram &&
        t.max_weight_gram >= chargeableWeightGram &&
        t.effective_from <= today &&
        (!t.effective_to || t.effective_to >= today),
    )
    .sort(
      (a, b) =>
        b.effective_from.localeCompare(a.effective_from) ||
        b.min_weight_gram - a.min_weight_gram ||
        b.id - a.id,
    );
  const tariff = matchingTariffs[0];
  if (!tariff || tariff.step_weight_gram < 1) {
    return {
      quote: null,
      reason: `Chưa có nấc bảng giá hiệu lực cho tuyến ${zoneLabel} ở mức ${chargeableWeightGram.toLocaleString("vi-VN")} g.`,
    };
  }
  const weightOverMin = Math.max(0, chargeableWeightGram - tariff.min_weight_gram);
  const steps = Math.floor((weightOverMin + tariff.step_weight_gram - 1) / tariff.step_weight_gram);
  const baseFreight = roundMoneyVnd(tariff.base_price + steps * tariff.step_price);
  const declaredValue = Number(draft.declaredValue) || 0;
  const valueAddedServices: Array<{ code: string; name: string; amount: number }> = [];
  let vasAmount = 0;
  for (const vasId of draft.selectedVasIds) {
    const vas = catalog.vasList.find((v) => v.id === vasId);
    if (!vas) continue;
    let fee =
      vas.fee_type === "percentage"
        ? roundMoneyVnd((declaredValue * vas.fee_value) / 100)
        : roundMoneyVnd(vas.fee_value);
    if (fee < vas.min_fee) fee = vas.min_fee;
    if (vas.max_fee !== null && fee > vas.max_fee) fee = vas.max_fee;
    fee = roundMoneyVnd(fee);
    valueAddedServices.push({ code: vas.code, name: vas.name, amount: fee });
    vasAmount = roundMoneyVnd(vasAmount + fee);
  }
  const surcharges: Array<{ code: string; name: string; amount: number }> = [];
  let surchargeAmount = 0;
  for (const sc of catalog.surcharges) {
    if (!sc.is_auto_applied || sc.code === "REMOTE_AREA") continue;
    const fee =
      sc.fee_type === "percentage"
        ? roundMoneyVnd((baseFreight * sc.fee_value) / 100)
        : roundMoneyVnd(sc.fee_value);
    surcharges.push({ code: sc.code, name: sc.name, amount: fee });
    surchargeAmount = roundMoneyVnd(surchargeAmount + fee);
  }
  const taxableAmount = roundMoneyVnd(baseFreight + vasAmount + surchargeAmount);
  const vat = roundMoneyVnd((taxableAmount * 10) / 100);
  const totalFreight = roundMoneyVnd(taxableAmount + vat);
  return {
    quote: {
      zoneType,
      zoneLabel,
      routeLabel,
      actualWeightGram,
      volumetricWeightGram,
      chargeableWeightGram,
      baseFreight,
      surcharges,
      valueAddedServices,
      vat,
      totalFreight,
      codAmount: Number(draft.codAmount) || 0,
    },
    reason: null,
  };
}
export function resolveFreightPaymentStatus(
  paymentMethod: ShipmentDraft["paymentMethod"],
  confirmedAtCounter: boolean,
): MockFreightPaymentStatus {
  return getMockFreightPaymentStatus(paymentMethod, confirmedAtCounter);
}
export async function createShipment(
  draft: ShipmentDraft,
  confirmedAtCounter: boolean,
): Promise<MockShipmentCreateResult> {
  if (USE_MOCK) {
    return createMockShipment(draft.paymentMethod, confirmedAtCounter);
  }
  const branchId = useBranchScopeStore.getState().activeBranchId;
  if (!branchId || branchId <= 0) {
    throw new Error("Vui lòng chọn một chi nhánh/bưu cục cụ thể trên thanh Phạm vi.");
  }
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
    mockPublicId: String(created.tracking_code ?? created.public_id ?? ""),
    createdAt: String(created.created_at ?? new Date().toISOString()),
    freightPaymentStatus: getMockFreightPaymentStatus(draft.paymentMethod, confirmedAtCounter),
  };
}