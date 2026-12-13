import axiosClient from "@/core/api/axiosClient";
import { fetchAllPages } from "@/core/api/fetchAllPages";
import type { ApiSuccessResponse } from "@/types/api.types";
import { createAddressBookSchema } from "../schemas/address-book.schema";
import type {
  AddressBookDataSource,
  AddressBookFormMode,
  AddressBookFormValues,
  AddressBookProvince,
  AddressBookWard,
  AddressType,
} from "../types/address-book.types";

/* -------------------------------------------------------------------------- */
/* Types & Errors                                                             */
/* -------------------------------------------------------------------------- */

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
}

export interface AddressBookRecord {
  public_id: string;
  address_type: AddressType;
  label: string;
  contact_name: string;
  phone_masked: string;
  province_id: number;
  province_name: string | null;
  district_id: number | null;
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

type RawAddressRecord = Omit<AddressBookRecord, "label"> & {
  label: string | null;
};

/* -------------------------------------------------------------------------- */
/* Geography Cache (Deduplicates StrictMode & Repeated Lookups)               */
/* -------------------------------------------------------------------------- */

let provincesCache: AddressBookProvince[] | null = null;
let provincesInFlight: Promise<AddressBookProvince[]> | null = null;

const wardsCache = new Map<string, AddressBookWard[]>();
const wardsInFlight = new Map<string, Promise<AddressBookWard[]>>();

function toResult<T>(data: T): AddressBookResult<T> {
  return { source: "api", notice: null, data };
}

function toAddressRecord(address: RawAddressRecord): AddressBookRecord {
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
  provinces: readonly AddressBookProvince[],
  wards: readonly AddressBookWard[],
): AddressBookFormValues {
  const validation = createAddressBookSchema(mode, provinces, wards).safeParse(
    values,
  );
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

/* -------------------------------------------------------------------------- */
/* Public Geography Endpoints                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Fetches active provinces with in-memory caching and in-flight deduplication.
 * Input: forceReload bypasses cached entries.
 * Output: AddressBookResult containing the active province list.
 */
export async function getAddressBookProvinces(
  forceReload = false,
): Promise<AddressBookResult<AddressBookProvince[]>> {
  if (!forceReload && provincesCache !== null) {
    return toResult(provincesCache);
  }

  if (forceReload) {
    provincesCache = null;
  }

  if (!provincesInFlight) {
    provincesInFlight = fetchAllPages<AddressBookProvince>(
      "/api/v1/public/provinces",
    )
      .then((items) => {
        provincesCache = items;
        return items;
      })
      .finally(() => {
        provincesInFlight = null;
      });
  }

  return toResult(await provincesInFlight);
}

/**
 * Fetches active wards filtered strictly by province_id with per-province cache.
 * Input: provinceId string and optional forceReload flag.
 * Output: AddressBookResult containing wards belonging to that province.
 */
export async function getAddressBookWards(
  provinceId: string,
  forceReload = false,
): Promise<AddressBookResult<AddressBookWard[]>> {
  const normalizedId = provinceId.trim();
  if (!normalizedId || Number(normalizedId) < 1) {
    return toResult([]);
  }

  if (!forceReload && wardsCache.has(normalizedId)) {
    return toResult(wardsCache.get(normalizedId) ?? []);
  }

  if (forceReload) {
    wardsCache.delete(normalizedId);
  }

  let request = wardsInFlight.get(normalizedId);
  if (!request) {
    request = fetchAllPages<AddressBookWard>("/api/v1/public/wards", {
      province_id: Number(normalizedId),
    })
      .then((items) => {
        wardsCache.set(normalizedId, items);
        return items;
      })
      .finally(() => {
        wardsInFlight.delete(normalizedId);
      });
    wardsInFlight.set(normalizedId, request);
  }

  return toResult(await request);
}

/* -------------------------------------------------------------------------- */
/* Customer Address CRUD Client                                               */
/* -------------------------------------------------------------------------- */

export function createAddressBookApi() {
  async function getAddresses(): Promise<
    AddressBookResult<AddressBookRecord[]>
  > {
    const response = await axiosClient.get<
      ApiSuccessResponse<RawAddressRecord[]>
    >("/api/v1/customer/addresses");
    return toResult(response.data.data.map(toAddressRecord));
  }

  async function saveAddress(
    mode: AddressBookFormMode,
    values: AddressBookFormValues,
  ): Promise<AddressBookResult<AddressBookRecord>> {
    const provincesResult = await getAddressBookProvinces();
    const wardsResult = values.province_id.trim()
      ? await getAddressBookWards(values.province_id)
      : toResult<AddressBookWard[]>([]);

    const validated = validateForm(
      mode,
      values,
      provincesResult.data,
      wardsResult.data,
    );

    const payload = {
      label: validated.label.trim() || null,
      contact_name: validated.contact_name,
      phone: validated.phone || undefined,
      address_type: validated.address_type,
      province_id: Number(validated.province_id),
      district_id: null,
      ward_id: Number(validated.ward_id),
      address_line: validated.address_line,
      is_default: validated.is_default,
    };

    const response =
      mode.mode === "create"
        ? await axiosClient.post<ApiSuccessResponse<RawAddressRecord>>(
            "/api/v1/customer/addresses",
            payload,
          )
        : await axiosClient.patch<ApiSuccessResponse<RawAddressRecord>>(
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
    async deleteAddress(
      publicId: string,
    ): Promise<AddressBookResult<{ public_id: string }>> {
      await axiosClient.delete<ApiSuccessResponse<null>>(
        `/api/v1/customer/addresses/${encodeURIComponent(publicId)}`,
      );
      return toResult({ public_id: publicId });
    },
  };
}
