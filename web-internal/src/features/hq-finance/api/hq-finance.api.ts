import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import type {
  ApiPaginationResponse,
  ApiSuccessResponse,
} from "@/types/api.types";
import { hqFinanceMock } from "./hq-finance.mock";
import type {
  CustomerInvoice,
  CustomerInvoiceInput,
  CustomerInvoiceStatus,
  Remittance,
  RemittanceStatus,
  RemittanceVerificationInput,
} from "../types/hq-finance.types";

interface ApiRemittance {
  public_id: string;
  remittance_code: string;
  source_branch_id: number;
  source_branch_code: string | null;
  source_branch_name: string | null;
  total_amount: number;
  receipt_image_url: string | null;
  status: RemittanceStatus;
  reject_reason: string | null;
  note: string | null;
  submitted_at: string | null;
  created_by_name: string | null;
  created_at: string;
  version: number;
}

interface ApiCustomerInvoice {
  public_id: string;
  invoice_code: string;
  customer_id: number | null;
  customer_code: string;
  customer_name: string;
  billing_period_start: string;
  billing_period_end: string;
  total_freight_ngtts: number;
  total_cod_collected: number;
  compensation_offset_amount: number;
  net_payable_amount: number;
  status: CustomerInvoiceStatus;
  settled_at: string | null;
  created_at: string;
  version: number;
}

async function runWithMock<T>(
  mockRequest: () => T,
  apiRequest: () => Promise<T>,
): Promise<T> {
  if (USE_MOCK) return mockRequest();
  return apiRequest();
}

export function mapRemittanceResponse(row: ApiRemittance): Remittance {
  return {
    public_id: row.public_id,
    remittance_code: row.remittance_code,
    branch_id: row.source_branch_id,
    branch_code: row.source_branch_code,
    branch_name: row.source_branch_name,
    amount: row.total_amount,
    submitted_at: row.submitted_at ?? row.created_at,
    submitted_by_name: row.created_by_name,
    receipt_image_url: row.receipt_image_url,
    status: row.status,
    reject_reason: row.reject_reason,
    note: row.note,
    version: row.version,
  };
}

export function mapCustomerInvoiceResponse(
  row: ApiCustomerInvoice,
): CustomerInvoice {
  return {
    public_id: row.public_id,
    invoice_code: row.invoice_code,
    customer_id: row.customer_id,
    customer_code: row.customer_code,
    customer_name: row.customer_name,
    billing_period: `${row.billing_period_start} – ${row.billing_period_end}`,
    ngtts_freight_amount: row.total_freight_ngtts,
    cod_collected_amount: row.total_cod_collected,
    compensation_offset_amount: row.compensation_offset_amount,
    settlement_balance: row.net_payable_amount,
    status: row.status,
    created_at: row.created_at,
    settled_at: row.settled_at,
    version: row.version,
  };
}

export function getRemittances(): Promise<Remittance[]> {
  return runWithMock(
    () => hqFinanceMock.listRemittances(),
    async () => {
      const response = await axiosClient.get<ApiPaginationResponse<ApiRemittance>>(
        "/api/v1/finance/remittances",
        { params: { page: 1, per_page: 100 } },
      );
      return response.data.data.map(mapRemittanceResponse);
    },
  );
}

export function verifyRemittance(
  remittance: Remittance,
  input: RemittanceVerificationInput,
): Promise<Remittance> {
  return runWithMock(
    () => hqFinanceMock.verifyRemittance(remittance.public_id, input),
    async () => {
      const isReject = input.status === "rejected";
      const action = isReject ? "reject" : "verify";
      const response = await axiosClient.post<ApiSuccessResponse<ApiRemittance>>(
        `/api/v1/finance/remittances/${encodeURIComponent(remittance.public_id)}/${action}`,
        isReject
          ? {
              version: remittance.version,
              reject_reason: input.reject_reason,
              note: input.note,
            }
          : { version: remittance.version, note: input.note },
      );
      return mapRemittanceResponse(response.data.data);
    },
  );
}

export function getCustomerInvoices(): Promise<CustomerInvoice[]> {
  return runWithMock(
    () => hqFinanceMock.listCustomerInvoices(),
    async () => {
      const response = await axiosClient.get<
        ApiPaginationResponse<ApiCustomerInvoice>
      >("/api/v1/finance/customer-invoices", {
        params: { page: 1, per_page: 100 },
      });
      return response.data.data.map(mapCustomerInvoiceResponse);
    },
  );
}

export function createCustomerInvoice(
  input: CustomerInvoiceInput,
): Promise<CustomerInvoice> {
  return runWithMock(
    () => hqFinanceMock.createCustomerInvoice(input),
    async () => {
      const response = await axiosClient.post<
        ApiSuccessResponse<ApiCustomerInvoice>
      >("/api/v1/finance/customer-invoices", input);
      return mapCustomerInvoiceResponse(response.data.data);
    },
  );
}

export function settleCustomerInvoice(
  invoice: CustomerInvoice,
): Promise<CustomerInvoice> {
  return runWithMock(
    () => hqFinanceMock.settleCustomerInvoice(invoice.public_id),
    async () => {
      const response = await axiosClient.post<
        ApiSuccessResponse<ApiCustomerInvoice>
      >(
        `/api/v1/finance/customer-invoices/${encodeURIComponent(invoice.public_id)}/settle`,
        { version: invoice.version },
      );
      return mapCustomerInvoiceResponse(response.data.data);
    },
  );
}
