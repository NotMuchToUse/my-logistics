export const PICKUP_MODES = [
  { value: "driver_pickup", label: "Tài xế đến lấy hàng", description: "Tài xế lấy hàng tại địa chỉ gửi đã lưu." },
  { value: "counter_dropoff", label: "Mang hàng ra bưu cục", description: "Hệ thống chọn bưu cục gần địa chỉ gửi để tiếp nhận." },
] as const;

export const DEFAULT_PICKUP_VALUES = {
  handoverMode: "driver_pickup" as const,
  addressId: "",
  parcelCount: 1,
  weightGram: 1000,
};
