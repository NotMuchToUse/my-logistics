import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import type { ApiSuccessResponse } from "@/types/api.types";
import type {
  ShipmentChargeSnapshot,
  ShipmentDetail,
  ShipmentParcel,
  ShipmentPrintLog,
  ShipmentStatusHistory,
} from "../types/shipment-detail.types";
function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function normalizeShipmentDetail(raw: Record<string, unknown>): ShipmentDetail {
  const existingSender =
    typeof raw.sender === "object" && raw.sender !== null
      ? (raw.sender as ShipmentDetail["sender"])
      : null;
  const existingReceiver =
    typeof raw.receiver === "object" && raw.receiver !== null
      ? (raw.receiver as ShipmentDetail["receiver"])
      : null;
  const sender =
    existingSender ??
    (raw.sender_name || raw.sender_phone || raw.sender_phone_masked || raw.sender_address
      ? {
          full_name: (raw.sender_name as string | null) ?? null,
          phone: (raw.sender_phone as string | null) ?? null,
          phone_masked: (raw.sender_phone_masked as string | null) ?? null,
          address_line: (raw.sender_address as string | null) ?? null,
        }
      : null);
  const receiver =
    existingReceiver ??
    (raw.recipient_name ||
    raw.recipient_phone ||
    raw.recipient_phone_masked ||
    raw.recipient_address
      ? {
          full_name: (raw.recipient_name as string | null) ?? null,
          phone: (raw.recipient_phone as string | null) ?? null,
          phone_masked: (raw.recipient_phone_masked as string | null) ?? null,
          address_line: (raw.recipient_address as string | null) ?? null,
        }
      : null);
  const rawParcels = Array.isArray(raw.shipment_parcels) ? raw.shipment_parcels : [];
  const parcels: ShipmentParcel[] = rawParcels.map((item, idx) => {
    const p = (item ?? {}) as Record<string, unknown>;
    return {
      id: (p.id as string | number) ?? `parcel-${p.parcel_index ?? idx + 1}`,
      parcel_code:
        (p.parcel_code as string | null) ??
        (p.parcel_barcode as string | null) ??
        `Kiện ${p.parcel_index ?? idx + 1}`,
      description: (p.description as string | null) ?? null,
      length_cm: toNumberOrNull(p.length_cm),
      width_cm: toNumberOrNull(p.width_cm),
      height_cm: toNumberOrNull(p.height_cm),
      actual_weight_kg: toNumberOrNull(p.actual_weight_kg),
      volumetric_weight_kg: toNumberOrNull(p.volumetric_weight_kg),
      chargeable_weight_kg: toNumberOrNull(p.chargeable_weight_kg),
      actual_weight_g:
        toNumberOrNull(p.actual_weight_g) ?? toNumberOrNull(p.actual_weight_gram),
      volumetric_weight_g:
        toNumberOrNull(p.volumetric_weight_g) ??
        toNumberOrNull(p.volumetric_weight_gram),
      chargeable_weight_g:
        toNumberOrNull(p.chargeable_weight_g) ??
        toNumberOrNull(p.chargeable_weight_gram),
    };
  });
  const rawVas = Array.isArray(raw.shipment_vas) ? raw.shipment_vas : [];
  const vas: ShipmentChargeSnapshot[] = rawVas.map((item, idx) => {
    const v = (item ?? {}) as Record<string, unknown>;
    return {
      id: (v.id as string | number) ?? (v.vas_id as string | number) ?? `vas-${idx + 1}`,
      code: (v.code as string | null) ?? (v.vas_code_snapshot as string | null) ?? null,
      name:
        (v.name as string | null) ??
        (v.vas_name as string | null) ??
        (v.vas_name_snapshot as string | null) ??
        null,
      amount: toNumberOrNull(v.amount) ?? toNumberOrNull(v.fee_amount),
      unit_price: toNumberOrNull(v.unit_price),
      quantity: toNumberOrNull(v.quantity),
    };
  });
  const rawSurcharges = Array.isArray(raw.shipment_surcharges)
    ? raw.shipment_surcharges
    : [];
  const surcharges: ShipmentChargeSnapshot[] = rawSurcharges.map((item, idx) => {
    const s = (item ?? {}) as Record<string, unknown>;
    return {
      id:
        (s.id as string | number) ??
        (s.surcharge_id as string | number) ??
        `surcharge-${idx + 1}`,
      code:
        (s.code as string | null) ??
        (s.surcharge_code_snapshot as string | null) ??
        null,
      name:
        (s.name as string | null) ??
        (s.surcharge_name as string | null) ??
        (s.surcharge_name_snapshot as string | null) ??
        null,
      amount: toNumberOrNull(s.amount) ?? toNumberOrNull(s.fee_amount),
      unit_price: toNumberOrNull(s.unit_price),
      quantity: toNumberOrNull(s.quantity),
    };
  });
  const rawHistory = Array.isArray(raw.shipment_status_history)
    ? raw.shipment_status_history
    : Array.isArray(raw.status_history)
      ? raw.status_history
      : [];
  const history: ShipmentStatusHistory[] = rawHistory.map((item, idx) => {
    const h = (item ?? {}) as Record<string, unknown>;
    const isPublicRaw = h.is_public_visible ?? h.is_public;
    const visibility =
      (h.visibility as ShipmentStatusHistory["visibility"]) ??
      (h.scope as ShipmentStatusHistory["scope"]) ??
      (isPublicRaw === true || isPublicRaw === 1 || isPublicRaw === "1"
        ? "public"
        : "internal");
    return {
      id: (h.id as string | number) ?? `history-${idx + 1}`,
      status: ((h.status ?? h.to_status ?? "") as string),
      description: (h.description as string | null) ?? (h.note as string | null) ?? null,
      occurred_at:
        (h.occurred_at as string | null) ?? (h.created_at as string | null) ?? null,
      location_name: (h.location_name as string | null) ?? null,
      visibility,
    };
  });
  const rawPrints = Array.isArray(raw.print_logs) ? raw.print_logs : [];
  const printLogs: ShipmentPrintLog[] = rawPrints.map((item, idx) => {
    const pl = (item ?? {}) as Record<string, unknown>;
    return {
      id: (pl.id as string | number) ?? `print-${idx + 1}`,
      print_type:
        (pl.print_type as string | null) ??
        (pl.document_type as string | null) ??
        null,
      printed_at:
        (pl.printed_at as string | null) ??
        (pl.created_at as string | null) ??
        null,
      printed_by_name:
        (pl.printed_by_name as string | null) ??
        (pl.employee_name as string | null) ??
        null,
      copies: toNumberOrNull(pl.copies) ?? toNumberOrNull(pl.print_count),
    };
  });
  return {
    ...(raw as unknown as ShipmentDetail),
    id: (raw.id as string | number) ?? (raw.public_id as string) ?? "",
    public_id: (raw.public_id as string) ?? "",
    tracking_code: (raw.tracking_code as string | null) ?? null,
    status: (raw.status as string | null) ?? null,
    service_name:
      (raw.service_name as string | null) ??
      (raw.service_type_name as string | null) ??
      null,
    created_at: (raw.created_at as string | null) ?? null,
    sender,
    receiver,
    shipment_parcels: parcels,
    shipment_vas: vas,
    shipment_surcharges: surcharges,
    base_shipping_fee:
      toNumberOrNull(raw.base_shipping_fee) ??
      toNumberOrNull(raw.base_freight_amount) ??
      toNumberOrNull(raw.freight_fee) ??
      toNumberOrNull(raw.shipping_fee),
    surcharge_amount: toNumberOrNull(raw.surcharge_amount),
    vas_amount: toNumberOrNull(raw.vas_amount),
    vat_amount: toNumberOrNull(raw.vat_amount),
    total_freight_amount: toNumberOrNull(raw.total_freight_amount),
    cod_amount: toNumberOrNull(raw.cod_amount),
    cod_fee: toNumberOrNull(raw.cod_fee),
    shipment_status_history: history,
    print_logs: printLogs,
  };
}
function createMockShipment(publicId: string): ShipmentDetail {
  return {
    id: 1,
    public_id: publicId,
    tracking_code: publicId,
    status: "in_transit",
    service_name: "Chuyển phát tiêu chuẩn",
    created_at: "2026-11-20T08:30:00+07:00",
    sender: {
      full_name: "Nguyễn Văn An",
      phone_masked: "09*****123",
      address_line: "12 Nguyễn Huệ",
      ward_name: "Bến Nghé",
      district_name: "Quận 1",
      province_name: "TP. Hồ Chí Minh",
    },
    receiver: {
      full_name: "Trần Thị Bình",
      phone_masked: "09*****456",
      address_line: "45 Lê Lợi",
      ward_name: "Hàng Trống",
      district_name: "Hoàn Kiếm",
      province_name: "Hà Nội",
    },
    shipment_parcels: [
      {
        id: "parcel-1",
        parcel_code: "PK-001",
        description: "Hàng dễ vỡ",
        length_cm: 30,
        width_cm: 20,
        height_cm: 15,
        actual_weight_kg: 2.4,
        volumetric_weight_kg: 1.8,
        chargeable_weight_kg: 2.4,
      },
    ],
    shipment_vas: [{ id: "vas-1", vas_name: "Bảo hiểm hàng hóa", amount: 15000 }],
    shipment_surcharges: [
      { id: "surcharge-1", surcharge_name: "Phụ phí vùng xa", amount: 10000 },
    ],
    base_shipping_fee: 45000,
    total_freight_amount: 77000,
    cod_amount: 250000,
    cod_fee: 5000,
    shipment_status_history: [
      {
        id: "history-1",
        status: "picked_up",
        description: "Bưu tá đã lấy hàng",
        occurred_at: "2026-11-20T09:00:00+07:00",
        location_name: "Bưu cục Quận 1",
        visibility: "public",
      },
      {
        id: "history-2",
        status: "in_transit",
        description: "Hàng đã rời trung tâm khai thác",
        occurred_at: "2026-11-21T02:15:00+07:00",
        location_name: "Trung tâm khai thác TP. Hồ Chí Minh",
        visibility: "internal",
      },
    ],
    print_logs: [
      {
        id: "print-1",
        print_type: "Phiếu gửi",
        printed_at: "2026-11-20T08:32:00+07:00",
        printed_by_name: "Nhân viên quầy",
        copies: 1,
      },
    ],
  };
}
export async function getShipmentDetail(
  publicId: string,
): Promise<ShipmentDetail> {
  if (USE_MOCK) {
    return createMockShipment(publicId);
  }
  const response = await axiosClient.get<ApiSuccessResponse<Record<string, unknown>>>(
    `/api/v1/shipments/${encodeURIComponent(publicId)}`,
  );
  return normalizeShipmentDetail(response.data.data ?? {});
}