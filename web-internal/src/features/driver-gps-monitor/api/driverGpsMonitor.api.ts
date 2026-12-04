import axiosClient from "@/core/api/axiosClient";
import type { ApiPaginationResponse } from "@/types/api.types";
import { toDriverViewModels } from "../driverGpsMonitor.schema";
import type { DriverGpsDriver, DriverGpsFixture } from "../driverGpsMonitor.types";

interface DriverGpsApiItem {
  branch_id: number | null;
  driver_id: number | null;
  driver_code: string;
  driver_name: string;
  latitude: number | string | null;
  longitude: number | string | null;
  speed_kmh: number | string | null;
  battery_level: number | null;
  recorded_at: string | null;
}

export class DriverGpsMonitorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriverGpsMonitorError";
  }
}

export async function getDriverGps(branchId: number | null, allowedBranchIds: number[]): Promise<DriverGpsDriver[]> {
  if (branchId !== null && !allowedBranchIds.includes(branchId)) {
    throw new DriverGpsMonitorError("Chi nhánh không thuộc phạm vi được cấp.");
  }

  const response = await axiosClient.get<ApiPaginationResponse<DriverGpsApiItem>>(
    "/api/v1/monitoring/driver-gps-logs",
    { params: { page: 1, per_page: 200, latest_only: true } },
  );
  const fixtures = response.data.data.flatMap((item): DriverGpsFixture[] => {
    if (item.branch_id === null || item.driver_id === null) return [];
    if (branchId !== null && item.branch_id !== branchId) return [];
    return [{
      driver_id: String(item.driver_id),
      branch_id: item.branch_id,
      full_name: item.driver_name,
      employee_code: item.driver_code,
      role_label: null,
      gps_logs: item.recorded_at
        ? [{
            latitude: item.latitude,
            longitude: item.longitude,
            speed_kmh: item.speed_kmh,
            battery_percent: item.battery_level,
            recorded_at: item.recorded_at,
          }]
        : [],
    }];
  });
  const visibleBranchIds = branchId === null
    ? [...new Set(fixtures.map((fixture) => fixture.branch_id))]
    : [branchId];

  return toDriverViewModels(fixtures, visibleBranchIds);
}
