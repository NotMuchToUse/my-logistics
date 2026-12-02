import axiosClient from "@/core/api/axiosClient";
import type {
  ApiPaginationResponse,
  ApiSuccessResponse,
} from "@/types/api.types";
import type {
  BranchApproval,
  BranchApprovalFilters,
  CreateApprovalInput,
  ReviewApprovalInput,
} from "../types/branch-approvals.types";

export function getBranchApprovals(
  filters: BranchApprovalFilters,
): Promise<BranchApproval[]> {
  const params: Record<string, string> = {
    page: "1",
    per_page: "100",
  };
  if (filters.search.trim()) params.search = filters.search.trim();
  if (filters.status !== "all") params.status = filters.status;
  if (filters.request_type !== "all") {
    params.request_type = filters.request_type;
  }
  return axiosClient
    .get<ApiPaginationResponse<BranchApproval>>("/api/v1/approvals", {
      params,
    })
    .then((response) => response.data.data);
}

export function createBranchApproval(
  input: CreateApprovalInput,
): Promise<BranchApproval> {
  return axiosClient
    .post<ApiSuccessResponse<BranchApproval>>("/api/v1/approvals", input, {
      headers: { "X-Branch-Id": String(input.branch_id) },
    })
    .then((response) => response.data.data);
}

export function reviewBranchApproval(
  approval: BranchApproval,
  input: ReviewApprovalInput,
  _reviewerName: string,
): Promise<BranchApproval> {
  return axiosClient
    .patch<ApiSuccessResponse<BranchApproval>>(
      `/api/v1/approvals/${encodeURIComponent(approval.public_id)}/review`,
      input,
      { headers: { "X-Branch-Id": String(approval.branch_id) } },
    )
    .then((response) => response.data.data);
}
