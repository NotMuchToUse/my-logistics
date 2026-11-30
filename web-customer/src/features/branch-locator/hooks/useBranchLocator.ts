import { useCallback, useEffect, useRef, useState } from "react";
import { fetchPublicBranches } from "@/features/branch-locator/api/branch-locator.api";
import type {
  LogisticsBranch,
  PublicBranchDirectory,
} from "@/features/branch-locator/types/branch-locator.types";

interface BranchSearchParams {
  province_id?: number;
  district_id?: number;
  keyword?: string;
  accepts_counter_dropoff?: boolean;
}

export function useBranchLocator() {
  const [directory, setDirectory] = useState<PublicBranchDirectory>({
    branches: [],
    provinces: [],
    districts: [],
  });
  const [branches, setBranches] = useState<LogisticsBranch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const requestGeneration = useRef(0);

  const searchBranches = useCallback(
    async (params: BranchSearchParams = {}) => {
      const requestId = ++requestGeneration.current;
      setIsLoading(true);
      setError("");

      try {
        const result = await fetchPublicBranches(params);
        if (requestId !== requestGeneration.current) return;
        setDirectory(result);
        setBranches(result.branches);
      } catch (searchError: unknown) {
        if (requestId === requestGeneration.current) {
          setDirectory({ branches: [], provinces: [], districts: [] });
          setBranches([]);
          setError(
            searchError instanceof Error
              ? searchError.message
              : "Không thể tải danh sách bưu cục.",
          );
        }
      } finally {
        if (requestId === requestGeneration.current) {
          setIsLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const requestId = ++requestGeneration.current;
    void fetchPublicBranches().then(
      (result) => {
        if (requestId !== requestGeneration.current) return;
        setDirectory(result);
        setBranches(result.branches);
        setIsLoading(false);
      },
      (searchError: unknown) => {
        if (requestId !== requestGeneration.current) return;
        setDirectory({ branches: [], provinces: [], districts: [] });
        setBranches([]);
        setError(
          searchError instanceof Error
            ? searchError.message
            : "Không thể tải danh sách bưu cục.",
        );
        setIsLoading(false);
      },
    );
    return () => {
      requestGeneration.current += 1;
    };
  }, []);

  return { directory, branches, isLoading, error, searchBranches };
}
