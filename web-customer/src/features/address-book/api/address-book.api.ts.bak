import axiosClient from "@/core/api/axiosClient";
import { fetchAllPages } from "@/core/api/fetchAllPages";
import type { ApiSuccessResponse } from "@/types/api.types";
import { createAddressBookSchema } from "../schemas/address-book.schema";
import type {
  AddressBookDataSource,
  AddressBookDistrict,
  AddressBookFormMode,
  AddressBookFormValues,
  AddressBookProvince,
  AddressType,
  AddressBookWard,
} from "../types/address-book.types";

export class AddressBookApiError extends Error {
  readonly reason: "INVALID_FORM" | "NOT_FOUND";
  readonly fieldErrors?: Record<string, string[]>;

  constructor(
    message: string,
    reason: "INVALID_FORM" | "NOT_FOUND",
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "AddressBookApiError";
    this.reason = reason;
    this.fieldErrors = fieldErrors;
  }
}

export interface AddressBookResult<T> {
  source: AddressBookDataSource;
  notice: null;
  data: T;
}

export interface AddressBookCatalogs {
  provinces: AddressBookProvince[];
  districts: AddressBookDistrict[];
  wards: AddressBookWard[];
}

export interface AddressBookRecord {
  public_id: string;
  address_type: AddressType;
  label: string;
  contact_name: string;
  phone_masked: string;
  province_id: number;
  province_name: string | null;
  district_id: number;
  district_name: string | null;
  ward_id: number;
  ward_name: string | null;
  address_line: string;
  is_default: boolean;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  updated_at: string;
}

function toResult<T>(data: T): AddressBookResult<T> {
  return { source: "api", notice: null, data };
}

function toAddressRecord(
  address: Omit<AddressBookRecord, "label"> & { label: string | null },
): AddressBookRecord {
  return { ...address, label: address.label ?? "" };
}

function getFormFieldErrors(
  issues: readonly { path: PropertyKey[]; message: string }[],
): Record<string, string[]> {
  return issues.reduce<Record<string, string[]>>((fieldErrors, issue) => {
    const field = issue.path.map(String).join(".");
    fieldErrors[field] = [...(fieldErrors[field] ?? []), issue.message];
    return fieldErrors;
  }, {});
}

function validateForm(
  mode: AddressBookFormMode,
  values: AddressBookFormValues,
  catalogs: AddressBookCatalogs,
): AddressBookFormValues {
  const validation = createAddressBookSchema(
    mode,
    catalogs.provinces,
    catalogs.districts,
    catalogs.wards,
  ).safeParse(values);

  if (!validation.success) {
    throw new AddressBookApiError(
      validation.error.issues[0]?.message ??
        "Vui lòng kiểm tra lại thông tin địa chỉ.",
      "INVALID_FORM",
      getFormFieldErrors(validation.error.issues),
    );
  }
  return validation.data;
}

export async function getAddressBookCatalogs(): Promise<
  AddressBookResult<AddressBookCatalogs>
> {
  const [provinces, districts, wards] = await Promise.all([
    fetchAllPages<AddressBookProvince>("/api/v1/public/provinces"),
    fetchAllPages<AddressBookDistrict>("/api/v1/public/districts"),
    fetchAllPages<AddressBookWard>("/api/v1/public/wards"),
  ]);
  return toResult({ provinces, districts, wards });
}

export async function getAddressBookDistricts(
  provinceId: string,
): Promise<AddressBookResult<AddressBookDistrict[]>> {
  return toResult(
    await fetchAllPages<AddressBookDistrict>("/api/v1/public/districts", {
      province_id: Number(provinceId),
    }),
  );
}

export async function getAddressBookWards(
  districtId: string,
): Promise<AddressBookResult<AddressBookWard[]>> {
  return toResult(
    await fetchAllPages<AddressBookWard>("/api/v1/public/wards", {
      district_id: Number(districtId),
    }),
  );
}

export function createAddressBookApi() {
  async function getAddresses(): Promise<
    AddressBookResult<AddressBookRecord[]>
  > {
    const response = await axiosClient.get<
      ApiSuccessResponse<Array<Omit<AddressBookRecord, "label"> & { label: string | null }>>
    >("/api/v1/customer/addresses");
    return toResult(response.data.data.map(toAddressRecord));
  }

  async function saveAddress(
    mode: AddressBookFormMode,
    values: AddressBookFormValues,
  ): Promise<AddressBookResult<AddressBookRecord>> {
    const [provinces, districts, wards] = await Promise.all([
      fetchAllPages<AddressBookProvince>("/api/v1/public/provinces"),
      fetchAllPages<AddressBookDistrict>("/api/v1/public/districts"),
      fetchAllPages<AddressBookWard>("/api/v1/public/wards"),
    ]);
    const catalogs = { provinces, districts, wards };
    const validated = validateForm(mode, values, catalogs);
    const payload = {
      label: validated.label.trim() || null,
      contact_name: validated.contact_name,
      phone: validated.phone || undefined,
      address_type: validated.address_type,
      province_id: Number(validated.province_id),
      district_id: Number(validated.district_id),
      ward_id: Number(validated.ward_id),
      address_line: validated.address_line,
      is_default: validated.is_default,
    };
    const response =
      mode.mode === "create"
        ? await axiosClient.post<ApiSuccessResponse<Omit<AddressBookRecord, "label"> & { label: string | null }>>(
            "/api/v1/customer/addresses",
            payload,
          )
        : await axiosClient.patch<ApiSuccessResponse<Omit<AddressBookRecord, "label"> & { label: string | null }>>(
            `/api/v1/customer/addresses/${encodeURIComponent(mode.public_id)}`,
            payload,
          );
    return toResult(toAddressRecord(response.data.data));
  }

  return {
    getAddresses,
    async createAddress(values: AddressBookFormValues) {
      return saveAddress({ mode: "create" }, values);
    },
    async updateAddress(publicId: string, values: AddressBookFormValues) {
      return saveAddress({ mode: "edit", public_id: publicId }, values);
    },
    async deleteAddress(publicId: string): Promise<
      AddressBookResult<{ public_id: string }>
    > {
      await axiosClient.delete<ApiSuccessResponse<null>>(
        `/api/v1/customer/addresses/${encodeURIComponent(publicId)}`,
      );
      return toResult({ public_id: publicId });
    },
  };
}
