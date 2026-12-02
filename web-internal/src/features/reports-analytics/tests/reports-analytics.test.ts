import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getMockCodDebt,
  getMockShipmentsSummary,
} from "../api/reports-analytics.mock";
import { mapShipmentsSummaryResponse } from "../api/reports-analytics.api";
import { exportReport } from "../utils/reports-export";

const filters = {
  from_date: "2026-11-24",
  to_date: "2026-11-30",
  branch_id: 3,
};

let exportedBlob: Blob | null;
let createObjectUrl: ReturnType<typeof vi.fn>;
let clickSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  exportedBlob = null;
  createObjectUrl = vi.fn((blob: Blob) => {
    exportedBlob = blob;
    return "blob:reports-test";
  });
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: createObjectUrl,
      revokeObjectURL: vi.fn(),
    }),
  );
  clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("reports analytics", () => {
  it("applies branch/date filters and keeps daily shipment totals consistent", () => {
    const report = getMockShipmentsSummary(filters);
    const cod = getMockCodDebt({
      ...filters,
      from_date: "2026-11-28",
    });

    expect(report.breakdown).toHaveLength(1);
    expect(report.total_shipments).toBe(128);
    expect(
      report.daily_trend.reduce((total, day) => total + day.total_shipments, 0),
    ).toBe(report.total_shipments);
    expect(cod.by_customer.map((row) => row.customer_code)).toEqual([
      "VST260001024",
    ]);
    expect(
      cod.summary.pending_amount +
        cod.summary.driver_holding_amount +
        cod.summary.branch_holding_amount +
        cod.by_branch.reduce((total, row) => total + row.remitted_amount, 0) +
        cod.summary.settled_amount,
    ).toBe(cod.summary.total_cod_amount);
  });

  it("maps report API aggregates without inventing shipment-level rows", () => {
    const report = mapShipmentsSummaryResponse({
      overview: {
        total_shipments: 4,
        delivered_count: 2,
        in_transit_count: 1,
        pending_count: 1,
        returned_count: 1,
        cancelled_count: 0,
        delivery_success_rate: 66.67,
        total_freight_amount: 250000,
        total_cod_amount: 500000,
        delivered_cod_amount: 200000,
      },
      by_branch: [
        {
          branch_id: 3,
          branch_name: "Chi nhánh 3",
          total_shipments: 4,
          delivered_count: 2,
          returned_count: 1,
          cod_amount: 500000,
        },
      ],
      by_date: [
        {
          date: "2026-11-30",
          total_shipments: 4,
          delivered_count: 2,
          returned_count: 1,
        },
      ],
    });

    expect(report.total_cod).toBe(500000);
    expect(report.breakdown[0]?.failed_shipments).toBe(2);
    expect(report.daily_trend[0]?.delivery_success_rate).toBe(66.67);
    expect(report.breakdown[0]).not.toHaveProperty("shipment_code");
  });

  it("exports a UTF-8 BOM CSV with report headers and values", async () => {
    await exportReport(
      [{ "Mã vận đơn": "VST-001", "COD (VND)": 1250000 }],
      "report",
      "csv",
    );

    expect(clickSpy).toHaveBeenCalledOnce();
    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(exportedBlob).not.toBeNull();
    const csv = new TextDecoder("utf-8", { ignoreBOM: true }).decode(
      await exportedBlob!.arrayBuffer(),
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Mã vận đơn,COD (VND)\r\nVST-001,1250000");
  });

  it("exports an Excel workbook that can be read with the expected rows", async () => {
    const rows = [{ "Chi nhánh": "Chi nhánh Đà Nẵng", "Tổng vận đơn": 128 }];

    await exportReport(rows, "report", "xlsx");

    expect(clickSpy).toHaveBeenCalledOnce();
    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(exportedBlob).not.toBeNull();
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(await exportedBlob!.arrayBuffer(), {
      type: "array",
    });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];

    expect(XLSX.utils.sheet_to_json(worksheet)).toEqual(rows);
  });
});
