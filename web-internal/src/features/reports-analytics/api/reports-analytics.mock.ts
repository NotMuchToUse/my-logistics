import type {
  CodDebtBranchRow,
  CodDebtReport,
  ReportsFilters,
  ShipmentBreakdownRow,
  ShipmentsSummaryReport,
} from "../types/reports-analytics.types";

interface MockShipmentBreakdownRow extends ShipmentBreakdownRow {
  service_id: number;
  service_name: string;
  outstanding_cod: number;
}

const mockBreakdown: MockShipmentBreakdownRow[] = [
  {
    branch_id: 3,
    branch_name: "Chi nhánh Đà Nẵng",
    service_id: 1,
    service_name: "Hỏa tốc",
    total_shipments: 128,
    delivered_shipments: 116,
    failed_shipments: 12,
    delivery_success_rate: 90.6,
    total_cod: 58_450_000,
    outstanding_cod: 4_250_000,
  },
  {
    branch_id: 4,
    branch_name: "Bưu cục Sơn Trà",
    service_id: 1,
    service_name: "Hỏa tốc",
    total_shipments: 94,
    delivered_shipments: 87,
    failed_shipments: 7,
    delivery_success_rate: 92.6,
    total_cod: 42_800_000,
    outstanding_cod: 2_100_000,
  },
  {
    branch_id: 5,
    branch_name: "Chi nhánh Hà Nội",
    service_id: 1,
    service_name: "Hỏa tốc",
    total_shipments: 106,
    delivered_shipments: 95,
    failed_shipments: 11,
    delivery_success_rate: 89.6,
    total_cod: 51_200_000,
    outstanding_cod: 3_600_000,
  },
];

const mockCodRows = [
  {
    shipment_code: "VST260001024",
    branch_id: 3,
    branch_name: "Chi nhánh Đà Nẵng",
    service_id: 1,
    service_name: "Hỏa tốc",
    recipient_name: "Nguyễn Minh Anh",
    cod_amount: 1_250_000,
    collected_cod: 0,
    outstanding_cod: 1_250_000,
    status: "pending" as const,
    due_date: "2026-11-30",
  },
  {
    shipment_code: "VST260001018",
    branch_id: 4,
    branch_name: "Bưu cục Sơn Trà",
    service_id: 1,
    service_name: "Hỏa tốc",
    recipient_name: "Trần Quốc Bảo",
    cod_amount: 2_400_000,
    collected_cod: 1_000_000,
    outstanding_cod: 1_400_000,
    status: "partial" as const,
    due_date: "2026-11-29",
  },
  {
    shipment_code: "VST260000997",
    branch_id: 5,
    branch_name: "Chi nhánh Hà Nội",
    service_id: 1,
    service_name: "Hỏa tốc",
    recipient_name: "Lê Thu Hà",
    cod_amount: 875_000,
    collected_cod: 875_000,
    outstanding_cod: 0,
    status: "collected" as const,
    due_date: "2026-11-28",
  },
  {
    shipment_code: "VST260000984",
    branch_id: 3,
    branch_name: "Chi nhánh Đà Nẵng",
    service_id: 1,
    service_name: "Hỏa tốc",
    recipient_name: "Phạm Gia Huy",
    cod_amount: 3_100_000,
    collected_cod: 0,
    outstanding_cod: 3_100_000,
    status: "pending" as const,
    due_date: "2026-11-27",
  },
];

function daysBetween(fromDate: string, toDate: string): string[] {
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  const dates: string[] = [];

  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    dates.push(
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
    );
  }

  return dates;
}

export function getMockShipmentsSummary(
  filters: ReportsFilters,
): ShipmentsSummaryReport {
  const breakdown = mockBreakdown.filter(
    (row) =>
      (filters.branch_id === undefined || row.branch_id === filters.branch_id) &&
      (filters.service_id === undefined || row.service_id === filters.service_id),
  );
  const totalShipments = breakdown.reduce((sum, row) => sum + row.total_shipments, 0);
  const deliveredShipments = breakdown.reduce(
    (sum, row) => sum + row.delivered_shipments,
    0,
  );
  const totalCod = breakdown.reduce((sum, row) => sum + row.total_cod, 0);
  const dates = daysBetween(filters.from_date, filters.to_date);
  const dailyTrend = dates.map((date, index) => {
      const dailyTotal =
        Math.floor(totalShipments / dates.length) +
        (index < totalShipments % dates.length ? 1 : 0);
      const dailyDelivered =
        Math.floor(deliveredShipments / dates.length) +
        (index < deliveredShipments % dates.length ? 1 : 0);
      return {
        date,
        total_shipments: dailyTotal,
        delivered_shipments: dailyDelivered,
        delivery_success_rate: dailyTotal
          ? Number(((dailyDelivered / dailyTotal) * 100).toFixed(1))
          : 0,
      };
    });

  return {
    total_shipments: totalShipments,
    delivered_shipments: deliveredShipments,
    in_transit_shipments: 0,
    pending_shipments: 0,
    returned_shipments: totalShipments - deliveredShipments,
    cancelled_shipments: 0,
    delivery_success_rate: totalShipments
      ? Number(((deliveredShipments / totalShipments) * 100).toFixed(1))
      : 0,
    total_freight_amount: 0,
    total_cod: totalCod,
    delivered_cod_amount: totalCod,
    daily_trend: dailyTrend,
    breakdown: breakdown.map((row) => ({
      branch_id: row.branch_id,
      branch_name: row.branch_name,
      total_shipments: row.total_shipments,
      delivered_shipments: row.delivered_shipments,
      failed_shipments: row.failed_shipments,
      delivery_success_rate: row.delivery_success_rate,
      total_cod: row.total_cod,
    })),
  };
}

export function getMockCodDebt(filters: ReportsFilters): CodDebtReport {
  const rows = mockCodRows.filter(
    (row) =>
      (filters.branch_id === undefined || row.branch_id === filters.branch_id) &&
      (filters.service_id === undefined || row.service_id === filters.service_id) &&
      row.due_date >= filters.from_date &&
      row.due_date <= filters.to_date,
  );
  const collectedCod = rows.reduce((sum, row) => sum + row.collected_cod, 0);
  const outstandingCod = rows.reduce((sum, row) => sum + row.outstanding_cod, 0);
  const pendingAmount = rows
    .filter((row) => row.status === "pending")
    .reduce((sum, row) => sum + row.cod_amount, 0);
  const driverHoldingAmount = rows
    .filter((row) => row.status === "partial")
    .reduce((sum, row) => sum + row.outstanding_cod, 0);
  const branches = new Map<number, CodDebtBranchRow>();
  for (const row of rows) {
    const branch = branches.get(row.branch_id) ?? {
      branch_id: row.branch_id,
      branch_code: "",
      branch_name: row.branch_name,
      pending_amount: 0,
      driver_holding_amount: 0,
      branch_holding_amount: 0,
      remitted_amount: 0,
      settled_amount: 0,
    };
    if (row.status === "pending") {
      branch.pending_amount += row.cod_amount;
    } else if (row.status === "partial") {
      branch.driver_holding_amount += row.outstanding_cod;
      branch.branch_holding_amount += row.collected_cod;
    } else if (row.status === "collected") {
      branch.branch_holding_amount += row.collected_cod;
    }
    branches.set(row.branch_id, branch);
  }

  return {
    summary: {
      pending_count: rows.filter((row) => row.status === "pending").length,
      pending_amount: pendingAmount,
      total_cod_amount: collectedCod + outstandingCod,
      collected_cod_amount: collectedCod,
      driver_holding_count: rows.filter((row) => row.status === "partial").length,
      driver_holding_amount: driverHoldingAmount,
      branch_holding_count: rows.filter((row) => row.collected_cod > 0).length,
      branch_holding_amount: collectedCod,
      customer_payable_count: rows.filter((row) => row.outstanding_cod > 0).length,
      customer_payable_amount: outstandingCod,
      settled_count: 0,
      settled_amount: 0,
    },
    by_branch: [...branches.values()],
    by_customer: rows.map((row) => ({
      customer_id: null,
      customer_code: row.shipment_code,
      customer_name: row.recipient_name,
      shipment_count: 1,
      unsettled_cod_amount: row.outstanding_cod,
      freight_amount: 0,
      net_customer_payable: row.outstanding_cod,
    })),
  };
}
