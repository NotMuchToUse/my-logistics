import { useCallback, useEffect, useState } from "react";
import {
  cancelPickupRequestApi,
  fetchCustomerShipmentsApi,
} from "@/features/my-shipments/api/my-shipments.api";
import type {
  CustomerShipmentsData,
  PickupRequestRecord,
} from "@/features/my-shipments/types/my-shipments.types";

function getErrorMessage(error: unknown): string {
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

  return error instanceof Error
    ? error.message
    : "Không thể tải dữ liệu vận đơn. Vui lòng thử lại.";
}

export function useMyShipments() {
  const [data, setData] = useState<CustomerShipmentsData>({
    shipments: [],
    pickupRequests: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [cancellingPublicId, setCancellingPublicId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(() => fetchCustomerShipmentsApi(), []);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setData(await loadData());
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError));
    } finally {
      setIsLoading(false);
    }
  }, [loadData]);

  useEffect(() => {
    let active = true;

    fetchCustomerShipmentsApi()
      .then((response) => {
        if (active) {
          setData(response);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getErrorMessage(requestError));
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const cancelPickupRequest = useCallback(
    async (request: PickupRequestRecord, reason: string) => {
      setCancellingPublicId(request.public_id);
      setError(null);

      try {
        const cancelledRequest = await cancelPickupRequestApi(
          request.public_id,
          reason,
        );
        setData((current) => ({
          ...current,
          pickupRequests: current.pickupRequests.map((item) =>
            item.public_id === cancelledRequest.public_id
              ? cancelledRequest
              : item,
          ),
        }));
        return true;
      } catch (requestError: unknown) {
        if (
          typeof requestError === "object" &&
          requestError !== null &&
          "code" in requestError &&
          requestError.code === "409_VERSION_CONFLICT"
        ) {
          try {
            setData(await loadData());
            setError("Yêu cầu vừa được cập nhật. Dữ liệu mới nhất đã tải; hãy kiểm tra trạng thái trước khi tiếp tục.");
          } catch (reloadError: unknown) {
            setError(getErrorMessage(reloadError));
          }
          return "conflict";
        }
        setError(getErrorMessage(requestError));
        return false;
      } finally {
        setCancellingPublicId(null);
      }
    },
    [loadData],
  );

  return {
    ...data,
    isLoading,
    cancellingPublicId,
    error,
    reload,
    cancelPickupRequest,
    clearError: () => setError(null),
  };
}
