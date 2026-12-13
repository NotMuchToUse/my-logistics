import axiosClient from "@/core/api/axiosClient";
import type { AddressBookRecord } from "@/features/address-book/api/address-book.api";
import { fetchCustomerShipmentsApi } from "@/features/my-shipments/api/my-shipments.api";
import type { PickupRequestRecord } from "@/features/my-shipments/types/my-shipments.types";
import type { ApiErrorResponse, ApiSuccessResponse } from "@/types/api.types";
import type { ChangePasswordFormValues } from "../schemas/change-password.schema";
import type {
  AccountApiErrorInfo,
  AccountMeData,
} from "../types/account-dashboard.types";

/* -------------------------------------------------------------------------- */
/* Error Normalization                                                        */
/* -------------------------------------------------------------------------- */

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (
    typeof value !== "object" ||
    value === null ||
    !("success" in value) ||
    value.success !== false ||
    !("error" in value)
  ) {
    return false;
  }

  const apiError = value.error;
  return (
    typeof apiError === "object" &&
    apiError !== null &&
    "message" in apiError &&
    typeof apiError.message === "string"
  );
}

/**
 * Normalizes API or runtime errors into a message and per-field error map.
 * Input: unknown error value and fallback text.
 * Output: normalized message and fieldErrors dictionary.
 */
export function extractAccountApiError(
  error: unknown,
  fallbackMessage: string,
): AccountApiErrorInfo {
  if (isApiErrorResponse(error)) {
    const fieldErrors = Object.fromEntries(
      Object.entries(error.error.details ?? {})
        .filter(([, messages]) => Array.isArray(messages) && messages.length > 0)
        .map(([field, messages]) => [field, messages[0]]),
    );

    return {
      message: error.error.message,
      fieldErrors,
    };
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return { message: error.message, fieldErrors: {} };
  }

  return { message: fallbackMessage, fieldErrors: {} };
}

/* -------------------------------------------------------------------------- */
/* Account & Profile Endpoints                                                */
/* -------------------------------------------------------------------------- */

/**
 * Fetches authenticated session details, roles, permissions, and customer profile.
 * Output: AccountMeData from GET /api/v1/auth/me.
 */
export async function fetchDashboardMeApi(): Promise<AccountMeData> {
  const response = await axiosClient.get<ApiSuccessResponse<AccountMeData>>(
    "/api/v1/auth/me",
  );
  return response.data.data;
}

/**
 * Changes the current user's password and revokes other active tokens.
 * Input: validated password change payload.
 */
export async function changePasswordApi(
  payload: ChangePasswordFormValues,
): Promise<void> {
  await axiosClient.post<ApiSuccessResponse<null>>(
    "/api/v1/auth/change-password",
    payload,
  );
}

/**
 * Revokes the current Bearer token on the server.
 */
export async function logoutSessionApi(): Promise<void> {
  await axiosClient.post<ApiSuccessResponse<null>>("/api/v1/auth/logout");
}

/* -------------------------------------------------------------------------- */
/* Activity & Address Endpoints                                               */
/* -------------------------------------------------------------------------- */

type AddressApiRow = Omit<AddressBookRecord, "label"> & {
  label: string | null;
};

interface PossiblePaginatedAddresses {
  success: true;
  data: AddressApiRow[];
  meta?: {
    pagination?: {
      total_pages?: number;
    };
  };
}

function normalizeAddress(row: AddressApiRow): AddressBookRecord {
  return {
    ...row,
    label: row.label ?? "",
  };
}

/**
 * Fetches saved customer addresses without loading unrelated geography catalogs.
 * Handles both paginated and plain array responses safely.
 * Output: list of normalized AddressBookRecord items.
 */
export async function fetchDashboardAddressesApi(): Promise<
  AddressBookRecord[]
> {
  const records: AddressBookRecord[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const response = await axiosClient.get<PossiblePaginatedAddresses>(
      "/api/v1/customer/addresses",
      { params: { page, per_page: 100 } },
    );

    const rows = Array.isArray(response.data.data) ? response.data.data : [];
    records.push(...rows.map(normalizeAddress));

    const nextTotalPages = response.data.meta?.pagination?.total_pages;
    totalPages =
      typeof nextTotalPages === "number" && nextTotalPages > 0
        ? nextTotalPages
        : 1;
    page += 1;
  } while (page <= totalPages && page <= 10);

  return records;
}

/**
 * Fetches pickup requests for the authenticated customer.
 * Output: list of PickupRequestRecord items.
 */
export async function fetchDashboardPickupRequestsApi(): Promise<
  PickupRequestRecord[]
> {
  const data = await fetchCustomerShipmentsApi();
  return data.pickupRequests;
}
