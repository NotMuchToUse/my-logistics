import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import customerShipmentsMock from "@/mocks/customerShipments.mock.json";
import authMock from "@/mocks/auth.mock.json";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import type {
  ApiPaginationResponse,
} from "@/types/api.types";
import type {
  CustomerShipmentsData,
  PickupRequestRecord,
  ShipmentRecord,
} from "@/features/my-shipments/types/my-shipments.types";
import { cancelMockPickupRequest } from "@/features/my-shipments/api/my-shipments.mock";

type MockShipmentRecord = Omit<ShipmentRecord, "kind">;

const mockShipments: ShipmentRecord[] =
  customerShipmentsMock.pagination_response.data.map(
    (shipment) => ({ ...shipment, kind: "shipment" }) as ShipmentRecord,
  );
const seededPickupRequests: PickupRequestRecord[] =
  customerShipmentsMock.pickup_requests_response.data.map((request) => ({
    ...request,
    status: request.status as PickupRequestRecord["status"],
    kind: "pickup_request",
  }));

const mockDataByOwner = new Map<string, CustomerShipmentsData>();

function getMockDataStore(owner: string): CustomerShipmentsData {
  if (!mockDataByOwner.has(owner)) {
    const demoOwner = authMock.success_response.data.customer.public_id;
    let initial = owner === demoOwner ? {
      shipments: mockShipments.map((shipment) => ({ ...shipment, shipment_parcels: shipment.shipment_parcels.map((parcel) => ({ ...parcel })), shipment_status_history: shipment.shipment_status_history.map((item) => ({ ...item })) })),
      pickupRequests: seededPickupRequests.map((request) => ({ ...request })),
    } : { shipments: [], pickupRequests: [] };
    try {
      const stored = localStorage.getItem(`vietstar-mock-shipments:${owner}`);
      if (stored) initial = JSON.parse(stored) as CustomerShipmentsData;
    } catch {
      // Invalid local demo data is ignored; production requests never read this key.
    }
    mockDataByOwner.set(owner, initial);
  }
  return mockDataByOwner.get(owner)!;
}

function getMockData(owner: string): CustomerShipmentsData {
  const records = getMockDataStore(owner);
  return {
    shipments: records.shipments.map((shipment) => ({
      ...shipment,
      shipment_parcels: shipment.shipment_parcels.map((parcel) => ({
        ...parcel,
      })),
      shipment_status_history: shipment.shipment_status_history.map((item) => ({
        ...item,
      })),
    })),
    pickupRequests: records.pickupRequests.map((request) => ({ ...request })),
  };
}

export async function fetchCustomerShipmentsApi(): Promise<CustomerShipmentsData> {
  if (USE_MOCK) {
    const session = useCustomerAuthStore.getState();
    const owner = session.customer?.public_id ?? session.user?.public_id ?? "anonymous";
    return getMockData(owner);
  }

  const [shipmentsResponse, pickupRequestsResponse] = await Promise.all([
    axiosClient.get<ApiPaginationResponse<MockShipmentRecord>>(
      "/api/v1/customer/shipments",
    ),
    axiosClient.get<ApiPaginationResponse<PickupRequestRecord>>(
      "/api/v1/customer/pickup-requests",
    ),
  ]);

  return {
    shipments: shipmentsResponse.data.data.map((shipment) => ({
      ...shipment,
      kind: "shipment",
    })),
    pickupRequests: pickupRequestsResponse.data.data.map((request) => ({
      ...request,
      kind: "pickup_request",
    })),
  };
}

export function recordMockPickupRequest(owner: string, receipt: {
  public_id: string;
  request_code: string;
  handover_mode: "driver_pickup" | "counter_dropoff";
  created_at: string;
}) {
  const data = getMockDataStore(owner);
  if (!data.pickupRequests.some((item) => item.public_id === receipt.public_id)) {
    data.pickupRequests = [{
      kind: "pickup_request",
      public_id: receipt.public_id,
      request_code: receipt.request_code,
      status: "pending",
      pickup_type: receipt.handover_mode,
      created_at: receipt.created_at,
      version: 1,
    }, ...data.pickupRequests];
    localStorage.setItem(`vietstar-mock-shipments:${owner}`, JSON.stringify(data));
  }
}

export async function cancelPickupRequestApi(
  owner: string,
  publicId: string,
  reason: string,
  expectedVersion: number,
): Promise<PickupRequestRecord> {
  if (USE_MOCK) {
    const ownerData = getMockDataStore(owner);
    const cancelledRequest = cancelMockPickupRequest(
      ownerData.pickupRequests,
      publicId,
      reason,
      expectedVersion,
    );
    ownerData.pickupRequests = ownerData.pickupRequests.map((request) =>
      request.public_id === publicId ? cancelledRequest : request,
    );
    localStorage.setItem(`vietstar-mock-shipments:${owner}`, JSON.stringify(ownerData));

    const linkedShipment = ownerData.shipments.find(
      (shipment) => shipment.tracking_code === cancelledRequest.tracking_code,
    );
    if (linkedShipment?.status === "pending_pickup") {
      linkedShipment.status = "cancelled";
      linkedShipment.shipment_status_history = [
        ...linkedShipment.shipment_status_history,
        {
          from_status: "pending_pickup",
          to_status: "cancelled",
          description: "Yêu cầu lấy hàng đã được khách hàng hủy.",
          is_public_visible: 1,
          occurred_at: new Date().toISOString().replace("T", " ").slice(0, 19),
        },
      ];
      localStorage.setItem(`vietstar-mock-shipments:${owner}`, JSON.stringify(ownerData));
    }
    return cancelledRequest;
  }

  void publicId;
  void reason;
  void expectedVersion;
  throw new Error("Hủy yêu cầu qua API thật đang BLOCKED: cần Leader duyệt method, route và DTO có expected version.");
}
