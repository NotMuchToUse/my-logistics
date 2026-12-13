export type WarehouseZoneType =
  | "intra_province"
  | "intra_region"
  | "inter_region_near"
  | "inter_region_far";

export interface WarehousePricingTariffRow {
  id: number;
  serviceTypeId: number;
  serviceLabel: string;
  zoneType: WarehouseZoneType;
  zoneLabel: string;
  minWeightGram: number;
  maxWeightGram: number;
  basePriceVnd: number;
  stepWeightGram: number;
  stepPriceVnd: number;
  effectiveFrom: string;
}

// ---------------------------------------------------------------------------
// Metadata (nguon tam: server-php/database/seeds/002_seed_shipment_master.sql)
// Sau nay co API/import tu admin thi thay the truc tiep mang du lieu ben duoi
// ---------------------------------------------------------------------------

export const WAREHOUSE_PRICING_META = {
  title: "BẢNG GIÁ VẬN CHUYỂN TẠM TÍNH",
  subtitle: "Đồng bộ dữ liệu mẫu từ pricing_tariffs (hiệu lực từ 01/01/2026)",
  sourceLabel: "Dữ liệu tạm — sẽ đồng bộ import từ trang quản trị",
  volumeDivisor: 6000,
  minChargeableGram: 500,
  codFeePercent: 1.2,
  minCodFeeVnd: 5000,
  remoteAreaFeeVnd: 15000,
} as const;

export const WAREHOUSE_PRICING_TARIFFS: WarehousePricingTariffRow[] = [
  {
    id: 1,
    serviceTypeId: 1,
    serviceLabel: "Gói 1 — Nhanh*",
    zoneType: "intra_province",
    zoneLabel: "Nội tỉnh",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 35000,
    stepWeightGram: 500,
    stepPriceVnd: 3000,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 2,
    serviceTypeId: 1,
    serviceLabel: "Gói 1 — Nhanh*",
    zoneType: "intra_region",
    zoneLabel: "Nội vùng",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 45000,
    stepWeightGram: 500,
    stepPriceVnd: 4000,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 3,
    serviceTypeId: 1,
    serviceLabel: "Gói 1 — Nhanh*",
    zoneType: "inter_region_near",
    zoneLabel: "Liên vùng gần",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 55000,
    stepWeightGram: 500,
    stepPriceVnd: 5000,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 4,
    serviceTypeId: 1,
    serviceLabel: "Gói 1 — Nhanh*",
    zoneType: "inter_region_far",
    zoneLabel: "Liên vùng xa",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 65000,
    stepWeightGram: 500,
    stepPriceVnd: 6000,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 5,
    serviceTypeId: 2,
    serviceLabel: "Gói 2 — Tiêu chuẩn*",
    zoneType: "intra_province",
    zoneLabel: "Nội tỉnh",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 25000,
    stepWeightGram: 500,
    stepPriceVnd: 2000,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 6,
    serviceTypeId: 2,
    serviceLabel: "Gói 2 — Tiêu chuẩn*",
    zoneType: "intra_region",
    zoneLabel: "Nội vùng",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 35000,
    stepWeightGram: 500,
    stepPriceVnd: 3000,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 7,
    serviceTypeId: 2,
    serviceLabel: "Gói 2 — Tiêu chuẩn*",
    zoneType: "inter_region_near",
    zoneLabel: "Liên vùng gần",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 45000,
    stepWeightGram: 500,
    stepPriceVnd: 4000,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 8,
    serviceTypeId: 2,
    serviceLabel: "Gói 2 — Tiêu chuẩn*",
    zoneType: "inter_region_far",
    zoneLabel: "Liên vùng xa",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 55000,
    stepWeightGram: 500,
    stepPriceVnd: 5000,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 9,
    serviceTypeId: 3,
    serviceLabel: "Gói 3 — Tiết kiệm*",
    zoneType: "intra_province",
    zoneLabel: "Nội tỉnh",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 18000,
    stepWeightGram: 500,
    stepPriceVnd: 1500,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 10,
    serviceTypeId: 3,
    serviceLabel: "Gói 3 — Tiết kiệm*",
    zoneType: "intra_region",
    zoneLabel: "Nội vùng",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 28000,
    stepWeightGram: 500,
    stepPriceVnd: 2500,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 11,
    serviceTypeId: 3,
    serviceLabel: "Gói 3 — Tiết kiệm*",
    zoneType: "inter_region_near",
    zoneLabel: "Liên vùng gần",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 38000,
    stepWeightGram: 500,
    stepPriceVnd: 3500,
    effectiveFrom: "2026-01-01",
  },
  {
    id: 12,
    serviceTypeId: 3,
    serviceLabel: "Gói 3 — Tiết kiệm*",
    zoneType: "inter_region_far",
    zoneLabel: "Liên vùng xa",
    minWeightGram: 0,
    maxWeightGram: 500000,
    basePriceVnd: 48000,
    stepWeightGram: 500,
    stepPriceVnd: 4500,
    effectiveFrom: "2026-01-01",
  },
];

export const WAREHOUSE_PRICING_NOTES: string[] = [
  "Giá trên là dữ liệu tham khảo tạm thời từ bộ khởi tạo hệ thống (002_seed_shipment_master.sql); sau khi hoàn thiện module quản trị web khách sẽ hỗ trợ import bảng giá và tính toán tự động.",
  "(*) Tên 3 gói dịch vụ (ID 1, 2, 3) tạm suy luận theo thứ tự đơn giá giảm dần và sẽ cập nhật tự động khi đồng bộ danh mục service_types từ hệ thống.",
  "Giá chưa bao gồm VAT, chi phí bốc xếp lên/xuống hàng và phí lưu kho theo diện tích hoặc pallet (báo giá riêng theo hợp đồng).",
  "Quy đổi trọng lượng thể tích: (Dài × Rộng × Cao) / 6.000 (cm → kg); trọng lượng tính cước tối thiểu: 500 g.",
  "Phí thu hộ COD tham khảo theo cấu hình mẫu: 1,2% (tối thiểu 5.000 đ/đơn); phụ phí vùng xa tham khảo: 15.000 đ/đơn.",
];

export const WAREHOUSE_ZONE_DESCRIPTIONS: Array<{ label: string; description: string }> = [
  {
    label: "Nội tỉnh (intra_province)",
    description: "Điểm gửi và điểm nhận thuộc cùng một tỉnh/thành phố.",
  },
  {
    label: "Nội vùng (intra_region)",
    description: "Khác tỉnh/thành nhưng nằm trong cùng miền (Bắc / Trung / Nam).",
  },
  {
    label: "Liên vùng gần (inter_region_near)",
    description: "Vận chuyển giữa miền Bắc ↔ miền Trung hoặc miền Trung ↔ miền Nam.",
  },
  {
    label: "Liên vùng xa (inter_region_far)",
    description: "Vận chuyển đường dài giữa miền Bắc ↔ miền Nam.",
  },
];

// ---------------------------------------------------------------------------
// Formatters
// ---------------------------------------------------------------------------

const vndFormatter = new Intl.NumberFormat("vi-VN");

export function formatVnd(amount: number): string {
  return `${vndFormatter.format(amount)} đ`;
}

export function formatWeightRangeKg(minGram: number, maxGram: number): string {
  const minKg = vndFormatter.format(minGram / 1000);
  const maxKg = vndFormatter.format(maxGram / 1000);
  return `${minKg} – ${maxKg} kg`;
}

export function formatDateVi(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) {
    return isoDate;
  }
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}