import axiosClient from "@/core/api/axiosClient";
import { fetchAllPages } from "@/core/api/fetchAllPages";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import type { ApiSuccessResponse } from "@/types/api.types";
import type {
  CustomerShipmentsData,
  PickupRequestRecord,
} from "@/features/my-shipments/types/my-shipments.types";

interface CustomerPickupRequest extends Omit<PickupRequestRecord, "kind" | "pickup_type"> {
  pickup_mode: string;
}

function requireCustomerSession(): void {
  const session = useCustomerAuthStore.getState();
  if (!session.isAuthenticated || !session.token) {
    throw new Error("Vui lòng đăng nhập để xem lịch sử yêu cầu gửi hàng.");
  }
}

function toPickupRequest(
  request: CustomerPickupRequest,
): PickupRequestRecord {
  const { pickup_mode, ...record } = request;
  return {
    ...record,
    pickup_type: pickup_mode,
    kind: "pickup_request",
  };
}

export async function fetchCustomerShipmentsApi(): Promise<CustomerShipmentsData> {
  requireCustomerSession();
  const pickupRequests = await fetchAllPages<CustomerPickupRequest>(
    "/api/v1/customer/pickup-requests",
  );
  return {
    shipments: [],
    pickupRequests: pickupRequests.map(toPickupRequest),
  };
}

export async function cancelPickupRequestApi(
  publicId: string,
  reason: string,
): Promise<PickupRequestRecord> {
  requireCustomerSession();
  const response = await axiosClient.post<
    ApiSuccessResponse<CustomerPickupRequest>
  >(
    `/api/v1/customer/pickup-requests/${encodeURIComponent(publicId)}/cancel`,
    { cancel_reason: reason },
  );
  return toPickupRequest(response.data.data);
}
