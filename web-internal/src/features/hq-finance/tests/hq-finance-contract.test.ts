import { describe, expect, it } from "vitest";
import {
  mapCustomerInvoiceResponse,
  mapRemittanceResponse,
} from "../api/hq-finance.api";

describe("HQ finance API response adapters", () => {
  it("maps remittance source fields and preserves the optimistic-lock version", () => {
    expect(
      mapRemittanceResponse({
        public_id: "01JREM",
        remittance_code: "REM-001",
        source_branch_id: 12,
        source_branch_code: "BC-12",
        source_branch_name: "Bưu cục 12",
        total_amount: 125000,
        receipt_image_url: null,
        status: "submitted",
        reject_reason: null,
        note: null,
        submitted_at: null,
        created_by_name: "Kế toán",
        created_at: "2026-01-15T08:30:00+07:00",
        version: 3,
      }),
    ).toMatchObject({
      branch_id: 12,
      branch_name: "Bưu cục 12",
      amount: 125000,
      submitted_at: "2026-01-15T08:30:00+07:00",
      version: 3,
    });
  });

  it("maps invoice totals, status, date range, and version without recomputing money", () => {
    expect(
      mapCustomerInvoiceResponse({
        public_id: "01JINV",
        invoice_code: "INV-001",
        customer_id: 9,
        customer_code: "CUS-009",
        customer_name: "Khách hàng",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-31",
        total_freight_ngtts: 500000,
        total_cod_collected: 700000,
        compensation_offset_amount: 25000,
        net_payable_amount: 225000,
        status: "issued",
        settled_at: null,
        created_at: "2026-02-01T08:00:00+07:00",
        version: 2,
      }),
    ).toMatchObject({
      billing_period: "2026-01-01 – 2026-01-31",
      ngtts_freight_amount: 500000,
      cod_collected_amount: 700000,
      compensation_offset_amount: 25000,
      settlement_balance: 225000,
      status: "issued",
      version: 2,
    });
  });
});
