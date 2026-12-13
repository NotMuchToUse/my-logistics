import { z } from "zod";
import type {
  AddressBookFormMode,
  AddressBookFormValues,
  AddressBookProvince,
  AddressBookWard,
} from "../types/address-book.types";

type CatalogId = number | string;

type ProvinceCatalogItem = Omit<AddressBookProvince, "id"> & {
  id: CatalogId;
};

type WardCatalogItem = Omit<AddressBookWard, "id" | "province_id"> & {
  id: CatalogId;
  province_id: CatalogId;
};

function getCatalogIdKey(id: CatalogId): string | null {
  if (typeof id === "string") {
    return id;
  }

  return Number.isSafeInteger(id) ? String(id) : null;
}

function addFieldIssue(
  context: z.RefinementCtx,
  field: keyof AddressBookFormValues,
  message: string,
): void {
  context.addIssue({
    code: "custom",
    path: [field],
    message,
  });
}

const addressTypeSchema = z
  .union([z.enum(["sender", "receiver", "both"]), z.literal("")])
  .pipe(
    z.enum(["sender", "receiver", "both"], "Vui lòng chọn loại địa chỉ."),
  );

/**
 * Builds the 2-level address validation schema (province -> ward).
 * Input: form mode and active province/ward catalogs for the selected province.
 * Output: Zod schema returning validated AddressBookFormValues.
 */
export function createAddressBookSchema(
  mode: AddressBookFormMode,
  provinces: readonly ProvinceCatalogItem[],
  wards: readonly WardCatalogItem[],
) {
  const phoneSchema =
    mode.mode === "create"
      ? z.string().trim().min(1, "Vui lòng nhập số điện thoại.")
      : z.string().trim();

  return z
    .object({
      label: z.string().trim(),
      contact_name: z
        .string()
        .trim()
        .min(1, "Vui lòng nhập họ tên người liên hệ."),
      phone: phoneSchema.refine(
        (phone) => !phone.includes("*"),
        "Vui lòng nhập số điện thoại mới thay vì số điện thoại đã che.",
      ),
      address_type: addressTypeSchema,
      province_id: z
        .string()
        .trim()
        .min(1, "Vui lòng chọn Tỉnh/Thành phố."),
      ward_id: z.string().trim().min(1, "Vui lòng chọn Phường/Xã."),
      address_line: z
        .string()
        .trim()
        .min(1, "Vui lòng nhập địa chỉ chi tiết."),
      is_default: z.boolean("Trạng thái mặc định phải là boolean."),
    })
    .superRefine((values, context) => {
      const { province_id: provinceId, ward_id: wardId } = values;

      const province =
        provinceId.length > 0
          ? provinces.find((item) => getCatalogIdKey(item.id) === provinceId)
          : undefined;
      const ward =
        wardId.length > 0
          ? wards.find((item) => getCatalogIdKey(item.id) === wardId)
          : undefined;

      const isProvinceAvailable = province?.is_active === 1;
      const isWardAvailable = ward?.is_active === 1;

      if (provinceId.length > 0 && !isProvinceAvailable) {
        addFieldIssue(
          context,
          "province_id",
          "Tỉnh/Thành phố đã chọn không còn khả dụng.",
        );
      }

      if (wardId.length > 0 && !isWardAvailable) {
        addFieldIssue(
          context,
          "ward_id",
          "Phường/Xã đã chọn không còn khả dụng.",
        );
      } else if (
        isProvinceAvailable &&
        isWardAvailable &&
        getCatalogIdKey(ward.province_id) !== provinceId
      ) {
        addFieldIssue(
          context,
          "ward_id",
          "Phường/Xã không thuộc Tỉnh/Thành phố đã chọn.",
        );
      }
    });
}
