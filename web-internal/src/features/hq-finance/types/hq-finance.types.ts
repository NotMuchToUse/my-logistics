export type RemittanceStatus =
  | "draft"
  | "submitted"
  | "verified"
  | "rejected";

export interface Remittance {
  public_id: string;
  remittance_code: string;
  branch_id: number;
  branch_code?: string | null;
  branch_name?: string | null;
  amount: number;
  submitted_at: string;
  submitted_by_name?: string | null;
  receipt_image_url: string | null;
  status: RemittanceStatus;
  reject_reason?: string | null;
  note?: string | null;
  version: number;
}

export interface RemittanceVerificationInput {
  status: Extract<RemittanceStatus, "verified" | "rejected">;
  note: string | null;
  reject_reason: string | null;
}

export type CustomerInvoiceStatus =
  | "draft"
  | "issued"
  | "partially_settled"
  | "settled"
  | "overdue"
  | "cancelled";

export interface CustomerInvoice {
  public_id: string;
  invoice_code: string;
  customer_id: number | null;
  customer_code: string;
  customer_name: string;
  billing_period: string;
  ngtts_freight_amount: number;
  cod_collected_amount: number;
  compensation_offset_amount: number;
  settlement_balance: number;
  status: CustomerInvoiceStatus;
  created_at: string;
  settled_at?: string | null;
  version: number;
}

export interface CustomerInvoiceInput {
  customer_id: number;
  billing_period_start: string;
  billing_period_end: string;
  due_date: string | null;
  compensation_offset_amount: number;
  note: string | null;
}
