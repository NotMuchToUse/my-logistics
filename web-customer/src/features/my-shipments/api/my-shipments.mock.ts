import { cancelPickupRequestSchema } from "../schemas/my-shipments.schema.ts";
import type { PickupRequestRecord } from "../types/my-shipments.types.ts";

export class PickupRequestConflictError extends Error {
  readonly code = "409_VERSION_CONFLICT";

  constructor() {
    super("Yêu cầu vừa được cập nhật. Đang tải lại dữ liệu mới nhất.");
    this.name = "PickupRequestConflictError";
  }
}

export function cancelMockPickupRequest(
  ownerRequests: PickupRequestRecord[],
  publicId: string,
  reason: string,
  expectedVersion: number,
): PickupRequestRecord {
  const parsedReason = cancelPickupRequestSchema.safeParse({ reason });
  if (!parsedReason.success) {
    throw new Error(parsedReason.error.issues[0]?.message ?? "Lý do hủy không hợp lệ.");
  }

  const request = ownerRequests.find((item) => item.public_id === publicId);
  if (!request) throw new Error("Không tìm thấy yêu cầu lấy hàng trong dữ liệu mẫu.");
  if (request.version !== expectedVersion) throw new PickupRequestConflictError();
  if (request.status !== "pending") {
    throw new Error("Only a pending pickup request can be cancelled.");
  }

  return {
    ...request,
    status: "cancelled",
    version: expectedVersion + 1,
    cancel_reason: parsedReason.data.reason,
  };
}
