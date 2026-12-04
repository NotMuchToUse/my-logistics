import type { ShipmentStatus } from "@/types/api.types";

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  draft: "Bản nháp",
  pending_pickup: "Chờ lấy hàng",
  picked_up: "Đã lấy hàng",
  in_warehouse: "Đang ở kho",
  bagged: "Đã đóng túi",
  in_transit: "Đang vận chuyển",
  out_for_delivery: "Đang giao hàng",
  delivered: "Đã giao hàng",
  delivery_failed: "Giao hàng chưa thành công",
  pending_return: "Chờ chuyển hoàn",
  returning: "Đang chuyển hoàn",
  returned: "Đã chuyển hoàn",
  incident: "Phát sinh sự cố",
  cancelled: "Đã hủy",
};

const statusLabels: Record<string, string> = SHIPMENT_STATUS_LABELS;

export function getTrackingTimestamp(value: string): number {
  return new Date(value.replace(" ", "T")).getTime();
}

export function getShipmentStatusLabel(status: string): string {
  return statusLabels[status] ?? status;
}

export function formatTrackingDate(value: string | undefined): string {
  if (!value) {
    return "Chưa có thông tin";
  }

  const date = new Date(getTrackingTimestamp(value));

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function maskPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");

  if (digits.length <= 3) {
    return "***";
  }

  return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
}
