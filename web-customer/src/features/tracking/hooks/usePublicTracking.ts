import { useEffect, useRef, useState } from "react";
import { fetchPublicTrackingApi } from "@/features/tracking/api/tracking.api";
import type { TrackingSearchResult } from "@/features/tracking/types/tracking.types";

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

export function usePublicTracking() {
  const [results, setResults] = useState<TrackingSearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
  const requestGeneration = useRef(0);

  useEffect(
    () => () => {
      requestGeneration.current += 1;
    },
    [],
  );

  async function searchTracking(codes: string[]): Promise<void> {
    const generation = ++requestGeneration.current;
    setIsLoading(true);
    setIsError(false);

    try {
      const uniqueCodes = [
        ...new Set(
          codes
            .map((code) => code.trim().toUpperCase())
            .filter((code) => code.length > 0),
        ),
      ];
      const trackingResults = await Promise.all(
        uniqueCodes.map(async (tracking_code) => {
          try {
            const shipment = await fetchPublicTrackingApi(tracking_code);
            return { tracking_code, shipment };
          } catch (error: unknown) {
            return { tracking_code, error: getErrorMessage(error) };
          }
        }),
      );

      if (generation === requestGeneration.current) {
        setResults(trackingResults);
        setIsError(trackingResults.some((result) => result.error !== undefined));
      }
    } catch {
      if (generation === requestGeneration.current) {
        setResults([]);
        setIsError(true);
      }
    } finally {
      if (generation === requestGeneration.current) {
        setIsLoading(false);
      }
    }
  }

  return { results, isLoading, isError, searchTracking };
}
