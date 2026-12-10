import type { UserBranchScope } from "../../../types/rbac.types";
export type DemoVnd = number & { readonly __demoSafeVnd: unique symbol };
export type DemoBranchScope = Pick<
  UserBranchScope,
  "scope_type" | "branch_id" | "warehouse_id"
>;
export type DemoCompensationMethod =
  | "bank_transfer"
  | "cash_voucher"
  | "invoice_offset";
export type DemoAllocationMethod = "company_100" | "staff_100" | "shared";
export type DemoCompensationStatus = "proposed" | "approved" | "paid" | "rejected";
export interface DemoIncident {
  id: string;
  incident_code: string;
  shipment_id: string;
  tracking_code?: string;
  branch_id: string;
  responsible_user_id: string | null;
}
export interface DemoResponsibleStaff {
  id: string;
  branch_id: string;
  full_name: string;
  employee_code: string;
}
export interface DemoCompensationProposal {
  incident_id: string;
  shipment_id: string;
  scope: DemoBranchScope;
  claimed_amount: DemoVnd;
  evidence_urls: readonly string[];
}
export interface DemoCompensationApproval {
  compensation_method: DemoCompensationMethod;
  approved_amount: DemoVnd;
  allocation_method: DemoAllocationMethod;
  company_liability_amount: DemoVnd;
  staff_liability_amount: DemoVnd;
  responsible_user_id: string | null;
}
type DemoCompensationBase = DemoCompensationProposal & {
  id: string;
  reject_reason?: string | null;
};
export type DemoCompensation =
  | (DemoCompensationBase & {
      status: "proposed" | "rejected";
      compensation_method?: never;
      approved_amount?: never;
      allocation_method?: never;
      company_liability_amount?: never;
      staff_liability_amount?: never;
      responsible_user_id?: never;
      approved_by?: never;
      paid_by?: never;
    })
  | (DemoCompensationBase &
      DemoCompensationApproval & {
        status: "approved";
        approved_by: string;
        paid_by?: never;
      })
  | (DemoCompensationBase &
      DemoCompensationApproval & {
        status: "paid";
        approved_by: string;
        paid_by: string;
      });