import { z } from "zod";
import axiosClient from "@/core/api/axiosClient";
import type { ApiPaginationResponse, ApiSuccessResponse } from "@/types/api.types";
import { trackingRangeInputSchema, trackingRangeRecordSchema } from "../schemas/trackingRange.schema";
import type {
  PrintCommand,
  PrintReceipt,
  TrackingRangeInput,
  TrackingRangeRecord,
  WaybillPrintModel,
  WaybillSession,
} from "../types/waybillPrint.types";
import { WaybillError } from "./waybillPrint.error";

const numericSchema = z.union([
  z.number(),
  z.string().regex(/^\d+$/).transform(Number),
]).pipe(z.number().int().nonnegative());
const nullableTextSchema = z.preprocess(
  (value: unknown) => value === null || value === undefined ? null : String(value),
  z.string().nullable(),
);
const shipmentSchema = z.object({
  public_id: z.string().min(1),
  tracking_code: z.string().min(1),
  sender_name: z.string(),
  sender_phone: z.string().nullable().optional(),
  sender_phone_masked: z.string().nullable().optional(),
  sender_address: z.string(),
  recipient_name: z.string(),
  recipient_phone: z.string().nullable().optional(),
  recipient_phone_masked: z.string().nullable().optional(),
  recipient_address: z.string(),
  parcel_count: numericSchema,
  total_actual_weight_gram: numericSchema.nullable().optional(),
  total_volumetric_weight_gram: numericSchema.nullable().optional(),
  chargeable_weight_gram: numericSchema.nullable().optional(),
  declared_value: nullableTextSchema,
  payment_method: z.enum(["ngttn", "ngtts", "nntn"]),
  base_freight_amount: nullableTextSchema,
  surcharge_amount: nullableTextSchema,
  vas_amount: nullableTextSchema,
  vat_amount: nullableTextSchema,
  total_freight_amount: nullableTextSchema,
  cod_amount: nullableTextSchema,
  created_at: z.string(),
  shipment_parcels: z.array(z.object({
    parcel_index: numericSchema,
    parcel_barcode: z.string(),
    actual_weight_gram: numericSchema.nullable().optional(),
  }).passthrough()),
}).passthrough();

const printLogSchema = z.object({
  document_type: z.string(),
  print_count: numericSchema,
  printed_at: z.string(),
});

const numericRangeRecordSchema = z.object({
  id: z.union([z.number(), z.string()]).transform(String),
  branch_id: z.union([z.number(), z.string()]).transform(String),
  prefix: z.string(),
  start_number: z.union([z.number(), z.string()]).transform(String),
  end_number: z.union([z.number(), z.string()]).transform(String),
  current_number: z.union([z.number(), z.string()]).transform(String),
  status: z.enum(["active", "exhausted", "suspended"]),
  created_at: z.string(),
  updated_at: z.string(),
});

function assertPrintAccess(session: WaybillSession): void {
  if (!session.authenticated) throw new WaybillError("401_UNAUTHORIZED", "Vui lòng đăng nhập lại.");
  if (!session.adminPreview && !session.roles.some((role) =>
    ["super_admin", "system_admin", "receptionist", "coordinator", "warehouse_staff", "branch_manager"].includes(role),
  )) {
    throw new WaybillError("403_FORBIDDEN", "Bạn không có quyền in chứng từ.");
  }
  if (session.branchId === null && !session.allBranches) {
    throw new WaybillError("403_BRANCH_SCOPE", "Chọn chi nhánh hợp lệ trước khi thao tác.");
  }
  if (session.branchId !== null && !session.allBranches && !session.allowedBranchIds.includes(session.branchId)) {
    throw new WaybillError("403_BRANCH_SCOPE", "Chi nhánh không thuộc phạm vi được cấp.");
  }
}

function assertRangeAccess(session: WaybillSession): void {
  if (!session.authenticated) throw new WaybillError("401_UNAUTHORIZED", "Vui lòng đăng nhập lại.");
  if (!session.adminPreview && !session.roles.includes("system_admin")) {
    throw new WaybillError("403_FORBIDDEN", "Bạn không có quyền quản lý dải mã.");
  }
  if (session.branchId === null && !session.allBranches) {
    throw new WaybillError("403_BRANCH_SCOPE", "Chọn phạm vi được cấp trước khi quản lý dải mã.");
  }
}

function toWaybillModel(raw: unknown): WaybillPrintModel {
  const shipment = shipmentSchema.parse(raw);
  return {
    publicId: shipment.public_id,
    trackingCode: shipment.tracking_code,
    sender: {
      name: shipment.sender_name,
      phoneDisplay: shipment.sender_phone_masked ?? shipment.sender_phone ?? null,
      addressDisplay: shipment.sender_address,
    },
    receiver: {
      name: shipment.recipient_name,
      phoneDisplay: shipment.recipient_phone_masked ?? shipment.recipient_phone ?? null,
      addressDisplay: shipment.recipient_address,
    },
    parcelCount: shipment.parcel_count,
    parcels: shipment.shipment_parcels.map((parcel) => ({
      parcelBarcode: parcel.parcel_barcode,
      parcelSequence: parcel.parcel_index,
      actualWeightGram: parcel.actual_weight_gram ?? null,
    })),
    serviceName: null,
    actualWeightGram: shipment.total_actual_weight_gram ?? null,
    volumetricWeightGram: shipment.total_volumetric_weight_gram ?? null,
    chargeableWeightGram: shipment.chargeable_weight_gram ?? null,
    freightAmount: shipment.total_freight_amount,
    codAmount: shipment.cod_amount,
    declaredValue: shipment.declared_value,
    paymentMethod: shipment.payment_method,
    createdAt: shipment.created_at,
    originBranchName: null,
    destinationBranchName: null,
    baseFreightAmount: shipment.base_freight_amount,
    surchargeAmount: shipment.surcharge_amount,
    vasAmount: shipment.vas_amount,
    discountAmount: "0",
    vatAmount: shipment.vat_amount,
  };
}

async function findShipmentPublicId(identifier: string): Promise<string> {
  if (/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i.test(identifier)) return identifier;
  const response = await axiosClient.get<ApiPaginationResponse<{ public_id: string }>>(
    "/api/v1/shipments",
    { params: { tracking_code: identifier, page: 1, per_page: 1 } },
  );
  const shipment = response.data.data[0];
  if (!shipment) throw new WaybillError("404_NOT_FOUND", "Không tìm thấy vận đơn.");
  return shipment.public_id;
}

export const waybillPrintApi = {
  async shipment(session: WaybillSession, identifier: string): Promise<WaybillPrintModel> {
    assertPrintAccess(session);
    const publicId = await findShipmentPublicId(identifier.trim());
    const response = await axiosClient.get<ApiSuccessResponse<unknown>>(
      `/api/v1/shipments/${encodeURIComponent(publicId)}`,
    );
    return toWaybillModel(response.data.data);
  },

  async log(session: WaybillSession, command: PrintCommand, _idempotencyKey: string): Promise<PrintReceipt> {
    assertPrintAccess(session);
    const response = await axiosClient.post<ApiSuccessResponse<unknown>>(
      `/api/v1/shipments/${encodeURIComponent(command.shipmentPublicId)}/print-logs`,
      {
        document_type: command.documentType,
        print_count: command.documentType === "barcode_sticker"
          ? Math.max(1, command.parcelBarcodes.length)
          : 1,
      },
      { headers: { "Idempotency-Key": _idempotencyKey } },
    );
    const result = printLogSchema.parse(response.data.data);
    return {
      printedAt: result.printed_at,
      message: response.data.message,
    };
  },

  async ranges(session: WaybillSession): Promise<TrackingRangeRecord[]> {
    assertRangeAccess(session);
    const response = await axiosClient.get<ApiSuccessResponse<unknown>>(
      "/api/v1/tracking-number-ranges",
    );
    const list = z.array(numericRangeRecordSchema).parse(response.data.data);
    return list.map((item) => trackingRangeRecordSchema.parse({
      ...item,
      branch_id: item.branch_id,
    }));
  },

  async save(
    session: WaybillSession,
    input: TrackingRangeInput,
    id: string | null,
    idempotencyKey: string,
  ): Promise<TrackingRangeRecord> {
    assertRangeAccess(session);
    const values = trackingRangeInputSchema.parse(input);
    const response = id === null
      ? await axiosClient.post<ApiSuccessResponse<unknown>>(
        "/api/v1/tracking-number-ranges",
        values,
        { headers: { "Idempotency-Key": idempotencyKey } },
      )
      : await axiosClient.patch<ApiSuccessResponse<unknown>>(
        `/api/v1/tracking-number-ranges/${encodeURIComponent(id)}`,
        values,
        { headers: { "Idempotency-Key": idempotencyKey } },
      );
    return trackingRangeRecordSchema.parse(numericRangeRecordSchema.parse(response.data.data));
  },

  async deactivate(
    session: WaybillSession,
    id: string,
    idempotencyKey: string,
  ): Promise<TrackingRangeRecord> {
    assertRangeAccess(session);
    const response = await axiosClient.post<ApiSuccessResponse<unknown>>(
      `/api/v1/tracking-number-ranges/${encodeURIComponent(id)}/deactivate`,
      {},
      { headers: { "Idempotency-Key": idempotencyKey } },
    );
    return trackingRangeRecordSchema.parse(numericRangeRecordSchema.parse(response.data.data));
  },
};
