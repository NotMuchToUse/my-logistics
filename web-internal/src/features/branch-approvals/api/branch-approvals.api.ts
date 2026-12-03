import axiosClient from "@/core/api/axiosClient";
import type {
  ApiPaginationResponse,
  ApiSuccessResponse,
} from "@/types/api.types";
import type {
  ApprovalRequestStatus,
  ApprovalRequestType,
  BranchApproval,
  BranchApprovalFilters,
  CreateApprovalInput,
  ReviewApprovalInput,
} from "../types/branch-approvals.types";

function toBackendApprovalType(type: ApprovalRequestType): string {
  switch (type) {
    case "cancel_delivered":
      return "cancel_delivered_shipment";
    case "redelivery_over_limit":
      return "extra_redelivery";
    default:
      return type;
  }
}

function fromBackendApprovalType(type: unknown): ApprovalRequestType {
  if (type === "cancel_delivered_shipment" || type === "cancel_delivered") {
    return "cancel_delivered";
  }
  if (type === "extra_redelivery" || type === "redelivery_over_limit") {
    return "redelivery_over_limit";
  }
  return "approve_return";
}

function mapApproval(raw: Record<string, unknown>): BranchApproval {
  return {
    public_id: String(raw.public_id ?? raw.id ?? ""),
    tracking_number: String(raw.tracking_number ?? raw.tracking_code ?? ""),
    request_type: fromBackendApprovalType(raw.request_type ?? raw.approval_type),
    branch_id: Number(raw.branch_id ?? 1),
    branch_code: raw.branch_code ? String(raw.branch_code) : null,
    branch_name: raw.branch_name ? String(raw.branch_name) : null,
    reason: String(raw.reason ?? ""),
    evidence_urls: Array.isArray(raw.evidence_urls)
      ? raw.evidence_urls.map((u) => String(u))
      : [],
    status: (raw.status as ApprovalRequestStatus) ?? "pending",
    requested_by_name: raw.requested_by_name ? String(raw.requested_by_name) : null,
    requested_at: String(raw.requested_at ?? raw.created_at ?? new Date().toISOString()),
    review_note: raw.review_note ? String(raw.review_note) : null,
    reviewed_by_name: raw.reviewed_by_name ? String(raw.reviewed_by_name) : null,
    reviewed_at: raw.reviewed_at ? String(raw.reviewed_at) : null,
    version: Number(raw.version ?? 1),
  };
}

export function getBranchApprovals(
  filters: BranchApprovalFilters,
): Promise<BranchApproval[]> {
  const params: Record<string, string> = {
    page: "1",
    per_page: "100",
  };
  if (filters.search.trim()) params.tracking_code = filters.search.trim();
  if (filters.status !== "all") params.status = filters.status;
  if (filters.request_type !== "all") {
    params.approval_type = toBackendApprovalType(filters.request_type);
  }
  return axiosClient
    .get<ApiPaginationResponse<Record<string, unknown>>>(
      "/api/v1/shipment-approval-requests",
      { params },
    )
    .then((response) => (response.data.data ?? []).map(mapApproval));
}

export function createBranchApproval(
  input: CreateApprovalInput,
): Promise<BranchApproval> {
  return axiosClient
    .post<ApiSuccessResponse<Record<string, unknown>>>(
      "/api/v1/shipment-approval-requests",
      {
        tracking_code: input.tracking_number,
        approval_type: toBackendApprovalType(input.request_type),
        reason: input.reason,
        evidence_urls: input.evidence_urls,
      },
      { headers: { "X-Branch-Id": String(input.branch_id) } },
    )
    .then((response) => mapApproval(response.data.data));
}

export function reviewBranchApproval(
  approval: BranchApproval,
  input: ReviewApprovalInput,
  _reviewerName: string,
): Promise<BranchApproval> {
  return axiosClient
    .post<ApiSuccessResponse<Record<string, unknown>>>(
      `/api/v1/shipment-approval-requests/${encodeURIComponent(approval.public_id)}/review`,
      {
        decision: input.status,
        review_note: input.review_note,
        version: input.version,
      },
      { headers: { "X-Branch-Id": String(approval.branch_id) } },
    )
    .then((response) => mapApproval(response.data.data));
}