export type VnRegion = "north" | "central" | "south";
export interface VnProvinceItem {
  id: number;
  code: number;
  name: string;
  division_type: string;
  codename: string;
  phone_code: number;
  region: VnRegion;
}
export interface VnWardItem {
  id: number;
  code: number;
  name: string;
  division_type: string;
  codename: string;
  province_code: number;
}
interface OpenApiProvinceRaw {
  code: number;
  name: string;
  division_type?: string;
  codename?: string;
  phone_code?: number;
  wards?: Array<{
    code: number;
    name: string;
    division_type?: string;
    codename?: string;
    province_code?: number;
  }>;
}
const API_V2_BASE = "https://provinces.open-api.vn/api/v2";
const PROVINCES_STORAGE_KEY = "vietcargo_vn_provinces_v2_34";
const WARDS_STORAGE_PREFIX = "vietcargo_vn_wards_v2_";
// Bảng phân vùng 34 Tỉnh/Thành phố sau sáp nhập (Nghị quyết 202/2025/QH15)
const PROVINCE_REGION_MAP: Record<number, VnRegion> = {
  // Miền Bắc (15)
  1: "north",  // Thành phố Hà Nội
  4: "north",  // Tỉnh Cao Bằng
  8: "north",  // Tỉnh Tuyên Quang (Hà Giang + Tuyên Quang)
  11: "north", // Tỉnh Điện Biên
  12: "north", // Tỉnh Lai Châu
  14: "north", // Tỉnh Sơn La
  15: "north", // Tỉnh Lào Cai (Lào Cai + Yên Bái)
  19: "north", // Tỉnh Thái Nguyên (Bắc Kạn + Thái Nguyên)
  20: "north", // Tỉnh Lạng Sơn
  22: "north", // Quảng Ninh
  24: "north", // Bắc Ninh (Bắc Giang + Bắc Ninh)
  25: "north", // Tỉnh Phú Thọ (Hòa Bình + Phú Thọ + Vĩnh Phúc)
  31: "north", // Thành phố Hải Phòng (Hải Dương + Hải Phòng)
  33: "north", // Tỉnh Hưng Yên (Hưng Yên + Thái Bình)
  37: "north", // Tỉnh Ninh Bình (Hà Nam + Nam Định + Ninh Bình)
  // Miền Trung - Tây Nguyên (11)
  38: "central", // Tỉnh Thanh Hóa
  40: "central", // Tỉnh Nghệ An
  42: "central", // Tỉnh Hà Tĩnh
  44: "central", // Tỉnh Quảng Trị (Quảng Bình + Quảng Trị)
  46: "central", // Thành phố Huế
  48: "central", // Thành phố Đà Nẵng (Đà Nẵng + Quảng Nam)
  51: "central", // Tỉnh Quảng Ngãi (Kon Tum + Quảng Ngãi)
  52: "central", // Tỉnh Gia Lai (Bình Định + Gia Lai)
  56: "central", // Tỉnh Khánh Hòa (Khánh Hòa + Ninh Thuận)
  66: "central", // Tỉnh Đắk Lắk (Đắk Lắk + Phú Yên)
  68: "central", // Tỉnh Lâm Đồng (Bình Thuận + Đắk Nông + Lâm Đồng)
  // Miền Nam (8)
  75: "south", // Đồng Nai (Bình Phước + Đồng Nai)
  79: "south", // Thành phố Hồ Chí Minh (BR-VT + Bình Dương + TP.HCM)
  80: "south", // Tỉnh Tây Ninh (Long An + Tây Ninh)
  82: "south", // Tỉnh Đồng Tháp (Đồng Tháp + Tiền Giang)
  86: "south", // Tỉnh Vĩnh Long (Bến Tre + Trà Vinh + Vĩnh Long)
  91: "south", // Tỉnh An Giang (An Giang + Kiên Giang)
  92: "south", // Thành phố Cần Thơ (Cần Thơ + Hậu Giang + Sóc Trăng)
  96: "south", // Tỉnh Cà Mau (Bạc Liêu + Cà Mau)
};
function resolveRegion(code: number): VnRegion {
  if (PROVINCE_REGION_MAP[code]) return PROVINCE_REGION_MAP[code];
  if (code <= 37) return "north";
  if (code <= 68) return "central";
  return "south";
}
let provincesMemoryCache: VnProvinceItem[] | null = null;
const wardsMemoryCache = new Map<number, VnWardItem[]>();
export async function fetchVnProvincesV2(signal?: AbortSignal): Promise<VnProvinceItem[]> {
  if (provincesMemoryCache && provincesMemoryCache.length > 0) {
    return provincesMemoryCache;
  }
  try {
    const cachedRaw = localStorage.getItem(PROVINCES_STORAGE_KEY);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as VnProvinceItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        provincesMemoryCache = parsed;
        return parsed;
      }
    }
  } catch {
    // Bỏ qua lỗi đọc localStorage
  }
  const response = await fetch(`${API_V2_BASE}/p/`, {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Không tải được danh sách 34 Tỉnh/Thành phố (HTTP ${response.status}).`);
  }
  const rawList = (await response.json()) as OpenApiProvinceRaw[];
  const normalized: VnProvinceItem[] = (Array.isArray(rawList) ? rawList : [])
    .map((item) => ({
      id: Number(item.code),
      code: Number(item.code),
      name: String(item.name ?? ""),
      division_type: String(item.division_type ?? ""),
      codename: String(item.codename ?? ""),
      phone_code: Number(item.phone_code ?? 0),
      region: resolveRegion(Number(item.code)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  provincesMemoryCache = normalized;
  try {
    localStorage.setItem(PROVINCES_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Bỏ qua nếu đầy bộ nhớ trình duyệt
  }
  return normalized;
}
export async function fetchVnWardsByProvinceV2(
  provinceCode: number | null | undefined,
  signal?: AbortSignal,
): Promise<VnWardItem[]> {
  if (!provinceCode || provinceCode <= 0) {
    return [];
  }
  const cachedMem = wardsMemoryCache.get(provinceCode);
  if (cachedMem) {
    return cachedMem;
  }
  const storageKey = `${WARDS_STORAGE_PREFIX}${provinceCode}`;
  try {
    const cachedRaw = localStorage.getItem(storageKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as VnWardItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        wardsMemoryCache.set(provinceCode, parsed);
        return parsed;
      }
    }
  } catch {
    // Bỏ qua lỗi đọc localStorage
  }
  const response = await fetch(`${API_V2_BASE}/p/${provinceCode}?depth=2`, {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Không tải được danh sách Phường/Xã/Đặc khu (HTTP ${response.status}).`);
  }
  const detail = (await response.json()) as OpenApiProvinceRaw;
  const normalized: VnWardItem[] = (Array.isArray(detail.wards) ? detail.wards : [])
    .map((w) => ({
      id: Number(w.code),
      code: Number(w.code),
      name: String(w.name ?? ""),
      division_type: String(w.division_type ?? ""),
      codename: String(w.codename ?? ""),
      province_code: Number(w.province_code ?? provinceCode),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  wardsMemoryCache.set(provinceCode, normalized);
  try {
    localStorage.setItem(storageKey, JSON.stringify(normalized));
  } catch {
    // Bỏ qua nếu đầy bộ nhớ trình duyệt
  }
  return normalized;
}