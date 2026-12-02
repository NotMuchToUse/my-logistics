import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import {
  getMockCodDebt,
  getMockShipmentsSummary,
} from "./reports-analytics.mock";
import type {
  CodDebtReport,
  ReportsFilters,
  ShipmentsSummaryReport,
} from "../types/reports-analytics.types";

interface ApiResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: { timestamp: string };
}

interface ApiShipmentsSummary {
  overview: {
    total_shipments: number;
    delivered_count: number;
    in_transit_count: number;
    pending_count: number;
    returned_count: number;
    cancelled_count: number;
    delivery_success_rate: number;
    total_freight_amount: number;
    total_cod_amount: number;
    delivered_cod_amount: number;
  };
  by_branch: Array<{
    branch_id: number | null;
    branch_name: string;
    total_shipments: number;
    delivered_count: number;
    returned_count: number;
    cod_amount: number;
  }>;
  by_date: Array<{
    date: string;
    total_shipments: number;
    delivered_count: number;
    returned_count: number;
  }>;
}

interface ApiCodDebtReport {
  summary: CodDebtReport["summary"];
  by_branch: CodDebtReport["by_branch"];
  by_customer: CodDebtReport["by_customer"];
}

export function mapShipmentsSummaryResponse(
  report: ApiShipmentsSummary,
): ShipmentsSummaryReport {
  return {
    total_shipments: report.overview.total_shipments,
    delivered_shipments: report.overview.delivered_count,
    in_transit_shipments: report.overview.in_transit_count,
    pending_shipments: report.overview.pending_count,
    returned_shipments: report.overview.returned_count,
    cancelled_shipments: report.overview.cancelled_count,
    delivery_success_rate: report.overview.delivery_success_rate,
    total_freight_amount: report.overview.total_freight_amount,
    total_cod: report.overview.total_cod_amount,
    delivered_cod_amount: report.overview.delivered_cod_amount,
    daily_trend: report.by_date.map((row) => {
      const completed = row.delivered_count + row.returned_count;
      return {
        date: row.date,
        total_shipments: row.total_shipments,
        delivered_shipments: row.delivered_count,
        delivery_success_rate:
          completed === 0
            ? 0
            : Number(((row.delivered_count / completed) * 100).toFixed(2)),
      };
    }),
    breakdown: report.by_branch.map((row) => {
      const completed = row.delivered_count + row.returned_count;
      return {
        branch_id: row.branch_id,
        branch_name: row.branch_name,
        total_shipments: row.total_shipments,
        delivered_shipments: row.delivered_count,
        failed_shipments: row.total_shipments - row.delivered_count,
        delivery_success_rate:
          completed === 0
            ? 0
            : Number(((row.delivered_count / completed) * 100).toFixed(2)),
        total_cod: row.cod_amount,
      };
    }),
  };
}

async function requestReport<TApi, TReport>(
  endpoint: string,
  filters: ReportsFilters,
  mapResponse: (data: TApi) => TReport,
  mock: () => TReport,
): Promise<TReport> {
  if (USE_MOCK) return mock();

  const { from_date, to_date, service_id, ...remainingFilters } = filters;
  const response = await axiosClient.get<ApiResponse<TApi>>(endpoint, {
    params: {
      ...remainingFilters,
      from: from_date,
      to: to_date,
      ...(service_id === undefined ? {} : { service_type_id: service_id }),
    },
    ...(filters.branch_id === undefined
      ? {}
      : { headers: { "X-Branch-Id": String(filters.branch_id) } }),
  });
  return mapResponse(response.data.data);
}

export const reportsAnalyticsApi = {
  shipmentsSummary: (filters: ReportsFilters) =>
    requestReport<ApiShipmentsSummary, ShipmentsSummaryReport>(
      "/api/v1/reports/shipments-summary",
      filters,
      mapShipmentsSummaryResponse,
      () => getMockShipmentsSummary(filters),
    ),
  codDebt: (filters: ReportsFilters) =>
    requestReport<ApiCodDebtReport, CodDebtReport>(
      "/api/v1/reports/cod-debt",
      filters,
      (report) => report,
      () => getMockCodDebt(filters),
    ),
};

export type { CodDebtReport, ReportsFilters, ShipmentsSummaryReport };
