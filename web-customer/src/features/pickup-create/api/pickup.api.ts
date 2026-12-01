import { USE_MOCK } from "@/core/api/axiosClient";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import { INTEGRATION_UNAVAILABLE } from "../constants/pickup.constants";
import { createMockPickupService, pickupFailure } from "./pickup.mock";
import { getMockAddressesForOwner } from "@/features/address-book/api/address-book.api";
import { recordMockPickupRequest } from "@/features/my-shipments/api/my-shipments.api";
import type { PickupDraft } from "../types/pickup.types";

export const IS_PICKUP_DEMO = USE_MOCK;
const mockService = createMockPickupService();

function requireSession() {
  const session = useCustomerAuthStore.getState();
  if (!session.isAuthenticated || !session.token || !session.customer) {
    throw pickupFailure("401_UNAUTHORIZED", "Vui lòng đăng nhập lại để tạo yêu cầu gửi hàng.");
  }
  if (!USE_MOCK) throw new Error(INTEGRATION_UNAVAILABLE);
  return session.customer?.public_id ?? session.user?.public_id ?? "unknown";
}

export async function loadPickupOptions() {
  const owner = requireSession();
  await new Promise((resolve) => setTimeout(resolve, 250));
  if (requireSession() !== owner) throw pickupFailure("401_UNAUTHORIZED", "Phiên đăng nhập đã thay đổi.");
  const addresses = getMockAddressesForOwner(owner)
    .filter((address) => address.address_type === "sender" || address.address_type === "both")
    .map((address, index) => ({
      id: index + 1,
      customer_id: 0,
      label: address.label,
      address_role: address.address_type,
      contact_name: address.contact_name,
      phone_masked: address.phone_masked,
      address_detail: address.address_line,
      deleted_at: null,
    }));
  mockService.setAddresses(owner, addresses);
  return { ...mockService.options(owner), addresses };
}

export async function createPickup(draft: PickupDraft, idempotencyKey: string) {
  const owner = requireSession();
  await new Promise((resolve) => setTimeout(resolve, 350));
  if (requireSession() !== owner) throw pickupFailure("401_UNAUTHORIZED", "Phiên đăng nhập đã thay đổi.");
  const receipt = mockService.create(owner, draft, idempotencyKey);
  recordMockPickupRequest(owner, receipt);
  return {
    success: true as const,
    message: "Đã tạo yêu cầu dùng thử. Chưa gửi đến đơn vị vận chuyển.",
    data: receipt,
    meta: { timestamp: new Date().toISOString() },
  };
}
