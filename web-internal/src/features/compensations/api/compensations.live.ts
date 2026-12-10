import { useAuthStore } from "@/core/stores/useAuthStore";
import axiosClient from "@/core/api/axiosClient";
import type {
  DemoBranchScope,
  DemoCompensation,
  DemoCompensationApproval,
  DemoCompensationProposal,
  DemoCompensationStatus,
  DemoIncident,
  DemoResponsibleStaff,
  DemoVnd,
} from "../types/compensations.types";
type ProposalInput = Pick<DemoCompensationProposal, "incident_id" | "claimed_amount" | "evidence_urls">;
function mapStatus(raw: unknown): DemoCompensationStatus {
  const val = String(raw ?? "proposed");
  if (val === "approved") return "approved";
  if (val === "paid" || val === "settled" || val === "completed") return "paid";
  if (val === "rejected" || val === "cancelled") return "rejected";
  return "proposed";
}
function mapCompensation(row: Record<string, unknown>, fallbackScope: DemoBranchScope): DemoCompensation {
  const status = mapStatus(row.status);
  const base = {
    id: String(row.public_id ?? row.id ?? ""),
    incident_id: String(row.incident_code ?? row.incident_id ?? ""),
    shipment_id: String(row.tracking_code ?? row.shipment_id ?? ""),
    scope: {
      scope_type: fallbackScope.scope_type,
      branch_id: Number(row.branch_id ?? fallbackScope.branch_id ?? 1),
      warehouse_id: fallbackScope.warehouse_id ?? null,
    },
    claimed_amount: Number(row.proposed_amount ?? row.claim_amount ?? row.claimed_amount ?? 0) as DemoVnd,
    evidence_urls: Array.isArray(row.evidence_urls) ? row.evidence_urls.map(String) : [],
    reject_reason: row.reject_reason ? String(row.reject_reason) : null,
  };
  if (status === "approved") {
    return {
      ...base,
      status: "approved",
      compensation_method: "bank_transfer",
      approved_amount: Number(row.approved_amount ?? base.claimed_amount) as DemoVnd,
      allocation_method: Number(row.employee_share_amount ?? 0) > 0
        ? (Number(row.company_share_amount ?? 0) > 0 ? "shared" : "staff_100")
        : "company_100",
      company_liability_amount: Number(row.company_share_amount ?? row.approved_amount ?? 0) as DemoVnd,
      staff_liability_amount: Number(row.employee_share_amount ?? 0) as DemoVnd,
      responsible_user_id: row.responsible_user_id ? String(row.responsible_user_id) : null,
      approved_by: String(row.approved_by_name ?? row.approved_by ?? "Quản lý"),
    };
  }
  if (status === "paid") {
    return {
      ...base,
      status: "paid",
      compensation_method: "bank_transfer",
      approved_amount: Number(row.approved_amount ?? base.claimed_amount) as DemoVnd,
      allocation_method: "company_100",
      company_liability_amount: Number(row.company_share_amount ?? row.approved_amount ?? 0) as DemoVnd,
      staff_liability_amount: Number(row.employee_share_amount ?? 0) as DemoVnd,
      responsible_user_id: row.responsible_user_id ? String(row.responsible_user_id) : null,
      approved_by: String(row.approved_by_name ?? row.approved_by ?? "Quản lý"),
      paid_by: String(row.paid_by_name ?? row.paid_by ?? "Kế toán"),
    };
  }
  return {
    ...base,
    status: status === "rejected" ? "rejected" : "proposed",
  };
}
export async function fetchLiveCompensationsDashboard(scope: DemoBranchScope): Promise<{
  records: DemoCompensation[];
  incidents: DemoIncident[];
  staff: DemoResponsibleStaff[];
}> {
  const [compRes, incRes, usersRes] = await Promise.all([
    axiosClient.get<{ data: Array<Record<string, unknown>> }>("/api/v1/compensations", { params: { page: 1, per_page: 100 } }),
    axiosClient.get<{ data: Array<Record<string, unknown>> }>("/api/v1/shipment-incidents", { params: { page: 1, per_page: 100 } }).catch(() => ({ data: { data: [] } })),
    (useAuthStore.getState().hasPermission("users.read") ? axiosClient.get<{ data: Array<Record<string, unknown>> }>("/api/v1/users", { params: { page: 1, per_page: 100 } }).catch(() => ({ data: { data: [] } })) : Promise.resolve({ data: { data: [] } })),
  ]);
  const records = (compRes.data.data ?? []).map((row) => mapCompensation(row, scope));
  const incidents: DemoIncident[] = (incRes.data.data ?? []).map((row) => ({
    id: String(row.id ?? row.public_id ?? ""),
    incident_code: String(row.incident_code ?? row.public_id ?? ""),
    shipment_id: String(row.shipment_id ?? row.id ?? ""),
    tracking_code: String(row.tracking_code ?? ""),
    branch_id: String(row.branch_id ?? scope.branch_id ?? ""),
    responsible_user_id: row.responsible_user_id ? String(row.responsible_user_id) : null,
  }));
  const staff: DemoResponsibleStaff[] = (usersRes.data.data ?? []).map((row) => ({
    id: String(row.id ?? row.public_id ?? ""),
    branch_id: String(row.branch_id ?? scope.branch_id ?? ""),
    full_name: String(row.full_name ?? "Nhân viên"),
    employee_code: String(row.employee_code ?? ""),
  }));
  return { records, incidents, staff };
}
export async function createLiveCompensationProposal(
  input: ProposalInput,
  incidents: DemoIncident[],
  branchId: number | null,
): Promise<void> {
  const matched = incidents.find((item) => item.id === input.incident_id);
  const resolvedBranchId = matched && /^\d+$/.test(matched.branch_id)
    ? Number(matched.branch_id)
    : (branchId ?? undefined);
  await axiosClient.post("/api/v1/compensations", {
    tracking_code: matched?.tracking_code || undefined,
    shipment_id: matched && /^\d+$/.test(matched.shipment_id) ? Number(matched.shipment_id) : undefined,
    branch_id: resolvedBranchId,
    incident_type: "other",
    reason: `Đề xuất đền bù từ sự cố ${matched?.incident_code ?? input.incident_id}`,
    proposed_amount: input.claimed_amount,
    evidence_urls: [...input.evidence_urls],
  });
}
export async function approveLiveCompensation(
  publicId: string,
  input: DemoCompensationApproval,
): Promise<void> {
  await axiosClient.post(`/api/v1/compensations/${encodeURIComponent(publicId)}/approve`, {
    approved_amount: input.approved_amount,
    company_share_amount: input.company_liability_amount,
    employee_share_amount: input.staff_liability_amount,
    responsible_user_id: input.responsible_user_id && /^\d+$/.test(input.responsible_user_id)
      ? Number(input.responsible_user_id)
      : undefined,
  });
}
export async function rejectLiveCompensation(
  publicId: string,
  rejectReason: string,
): Promise<void> {
  await axiosClient.post(`/api/v1/compensations/${encodeURIComponent(publicId)}/reject`, {
    reject_reason: rejectReason.trim(),
  });
}