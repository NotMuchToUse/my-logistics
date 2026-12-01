import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import trackingMock from "@/mocks/tracking.mock.json";
import type { ApiSuccessResponse } from "@/types/api.types";
import { MOCK_TRACKING_CODE } from "@/features/tracking/constants/tracking.constants";
import type { PublicTrackingShipment } from "@/features/tracking/types/tracking.types";
import type { TrackingSearchResult } from "@/features/tracking/types/tracking.types";

const MAX_TRACKING_CONCURRENCY = 4;
let activeTrackingRequests = 0;
const trackingRequestWaiters: Array<() => void> = [];

async function withTrackingRequestSlot<T>(request: () => Promise<T>): Promise<T> {
  if (activeTrackingRequests >= MAX_TRACKING_CONCURRENCY) {
    await new Promise<void>((resolve) => trackingRequestWaiters.push(resolve));
  } else {
    activeTrackingRequests += 1;
  }

  try {
    return await request();
  } finally {
    const nextWaiter = trackingRequestWaiters.shift();
    if (nextWaiter) {
      nextWaiter();
    } else {
      activeTrackingRequests -= 1;
    }
  }
}

const mockShipment: PublicTrackingShipment =
  trackingMock.success_response.data;

function getMockShipment(trackingCode: string): PublicTrackingShipment | null {
  return trackingCode.toUpperCase() === MOCK_TRACKING_CODE
    ? mockShipment
    : null;
}

export async function fetchPublicTrackingApi(
  trackingCode: string,
): Promise<PublicTrackingShipment> {
  const normalizedCode = trackingCode.trim().toUpperCase();
  if (!normalizedCode) {
    throw new Error("Vui lòng nhập mã vận đơn.");
  }

  if (USE_MOCK) {
    const shipment = getMockShipment(normalizedCode);

    if (!shipment) {
      throw new Error(trackingMock.error_response.error.message);
    }

    return shipment;
  }

  const response = await axiosClient.get<
    ApiSuccessResponse<PublicTrackingShipment>
  >(`/api/v1/public/tracking/${encodeURIComponent(normalizedCode)}`);

  return response.data.data;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "error" in error &&
    typeof error.error === "object" &&
    error.error !== null &&
    "message" in error.error &&
    typeof error.error.message === "string"
  ) {
    return error.error.message;
  }

  return "Không thể tra cứu vận đơn. Vui lòng thử lại.";
}

export async function searchPublicTracking(
  codes: string[],
): Promise<TrackingSearchResult[]> {
  const uniqueCodes = [
    ...new Set(
      codes
        .map((code) => code.trim().toUpperCase())
        .filter((code) => code.length > 0),
    ),
  ];
  const results = new Array<TrackingSearchResult>(uniqueCodes.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < uniqueCodes.length) {
      const index = nextIndex;
      nextIndex += 1;
      const tracking_code = uniqueCodes[index];

      try {
        const shipment = await withTrackingRequestSlot(() =>
          fetchPublicTrackingApi(tracking_code),
        );
        results[index] = { tracking_code, shipment };
      } catch (error: unknown) {
        results[index] = { tracking_code, error: getErrorMessage(error) };
      }
    }
  }

  const workerCount = Math.min(MAX_TRACKING_CONCURRENCY, uniqueCodes.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return results;
}
