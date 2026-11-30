import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getMockCodDebt,
  getMockShipmentsSummary,
} from "../api/reports-analytics.mock";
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
    expect(cod.rows.map((row) => row.shipment_code)).toEqual([
      "VST260001024",
    ]);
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
