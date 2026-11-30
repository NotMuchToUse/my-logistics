import { toast } from "sonner";
import { isApiClientNetworkError } from "@/core/api/apiError";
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

async function requestReport<T>(
  endpoint: string,
  filters: ReportsFilters,
  mock: () => T,
): Promise<T> {
  if (USE_MOCK) return mock();

  try {
    const response = await axiosClient.get<ApiResponse<T>>(endpoint, {
      params: filters,
      ...(filters.branch_id === undefined
        ? {}
        : { headers: { "X-Branch-Id": String(filters.branch_id) } }),
    });
    return response.data.data;
  } catch (error) {
    if (!import.meta.env.DEV || !isApiClientNetworkError(error)) throw error;

    console.warn(
      `Không gọi được API ${endpoint}; chuyển sang dữ liệu mẫu dev.`,
      error,
    );
    toast.warning("Không kết nối được API báo cáo; đang dùng dữ liệu mẫu trên máy.");
    return mock();
  }
}

export const reportsAnalyticsApi = {
  shipmentsSummary: (filters: ReportsFilters) =>
    requestReport(
      "/api/v1/reports/shipments-summary",
      filters,
      () => getMockShipmentsSummary(filters),
    ),
  codDebt: (filters: ReportsFilters) =>
    requestReport(
      "/api/v1/reports/cod-debt",
      filters,
      () => getMockCodDebt(filters),
    ),
};

export type { CodDebtReport, ReportsFilters, ShipmentsSummaryReport };
