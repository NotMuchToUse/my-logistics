import axiosClient from "@/core/api/axiosClient";
import { fetchAllPages } from "@/core/api/fetchAllPages";
import type {
  BranchDistrict,
  BranchProvince,
  LogisticsBranch,
  PublicBranchDirectory,
} from "@/features/branch-locator/types/branch-locator.types";

interface BranchSearchParams {
  province_id?: number;
  district_id?: number;
  keyword?: string;
  accepts_counter_dropoff?: boolean;
}

export async function fetchPublicBranches(
  params: BranchSearchParams = {},
): Promise<PublicBranchDirectory> {
  const [branchesResponse, provinces, districts] = await Promise.all([
    axiosClient.get<{ success: true; data: Omit<LogisticsBranch, "id">[] }>(
      "/api/v1/public/branches",
      {
        params: {
          province_id: params.province_id,
          district_id: params.district_id,
          search: params.keyword?.trim() || undefined,
          accepts_counter_dropoff:
            params.accepts_counter_dropoff === undefined
              ? undefined
              : params.accepts_counter_dropoff
                ? 1
                : 0,
          limit: 200,
        },
      },
    ),
    fetchAllPages<BranchProvince>("/api/v1/public/provinces"),
    fetchAllPages<BranchDistrict>("/api/v1/public/districts"),
  ]);

  return {
    branches: branchesResponse.data.data.map((branch, index) => ({
      ...branch,
      id: index + 1,
    })),
    provinces,
    districts,
  };
}
