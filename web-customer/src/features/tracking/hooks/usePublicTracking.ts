import { useEffect, useRef, useState } from "react";
import { searchPublicTracking } from "@/features/tracking/api/tracking.api";
import type { TrackingSearchResult } from "@/features/tracking/types/tracking.types";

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
      const trackingResults = await searchPublicTracking(codes);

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
