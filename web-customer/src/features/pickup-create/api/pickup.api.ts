import axiosClient from "@/core/api/axiosClient";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import { createAddressBookApi } from "@/features/address-book/api/address-book.api";
import { fetchPublicBranches } from "@/features/branch-locator/api/branch-locator.api";
import type { ApiSuccessResponse } from "@/types/api.types";
import type {
  PickupDraft,
  PickupOptions,
  PickupReceipt,
} from "../types/pickup.types";

interface CustomerPickupResponse extends Omit<PickupReceipt, "handover_mode"> {
  pickup_mode: PickupDraft["handoverMode"];
}

function requireCustomerSession(): void {
  const session = useCustomerAuthStore.getState();
  if (!session.isAuthenticated || !session.token) {
    throw new Error("Vui lòng đăng nhập lại để tạo yêu cầu gửi hàng.");
  }
}

export function normalizePickupDraft(draft: PickupDraft): PickupDraft {
  return { ...draft, addressId: draft.addressId.trim() };
}

export async function loadPickupOptions(): Promise<PickupOptions> {
  requireCustomerSession();
  const [addressResult, branchDirectory] = await Promise.all([
    createAddressBookApi().getAddresses(),
    fetchPublicBranches({ accepts_counter_dropoff: true }),
  ]);
  return {
    addresses: addressResult.data
      .filter(
        (address) =>
          address.address_type === "sender" ||
          address.address_type === "both",
      )
      .map((address) => ({
        id: address.public_id,
        label: address.label || "Địa chỉ đã lưu",
        address_role: address.address_type,
        contact_name: address.contact_name,
        phone_masked: address.phone_masked,
        address_detail: address.address_line,
        province_id: address.province_id,
        district_id: address.district_id,
      })),
    branches: branchDirectory.branches
      .filter((branch) => Boolean(branch.accepts_counter_dropoff))
      .map((branch) => ({
        public_id: branch.public_id,
        name: branch.name,
        address_detail: branch.address_line,
        latitude: branch.latitude,
        longitude: branch.longitude,
        operating_hours: branch.operating_hours ?? "",
      })),
  };
}

export async function createPickup(
  draft: PickupDraft,
  idempotencyKey: string,
): Promise<ApiSuccessResponse<PickupReceipt>> {
  requireCustomerSession();
  const normalizedDraft = normalizePickupDraft(draft);
  const response = await axiosClient.post<
    ApiSuccessResponse<CustomerPickupResponse>
  >(
    "/api/v1/customer/pickup-requests",
    {
      address_public_id: normalizedDraft.addressId,
      pickup_mode: normalizedDraft.handoverMode,
      estimated_parcel_count: normalizedDraft.parcelCount,
      estimated_weight_gram: normalizedDraft.weightGram,
    },
    { headers: { "Idempotency-Key": idempotencyKey } },
  );
  const { pickup_mode, ...receipt } = response.data.data;
  return {
    ...response.data,
    data: { ...receipt, handover_mode: pickup_mode },
  };
}
