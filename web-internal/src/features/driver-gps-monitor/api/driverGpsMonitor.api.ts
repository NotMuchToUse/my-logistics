import { USE_MOCK } from "@/core/api/axiosClient";
import { driverGpsMonitorFixtures } from "@/mocks/driverGpsMonitor.mock";
import type { ApiSuccessResponse } from "@/types/api.types";
import { DRIVER_GPS_API_BLOCKED_MESSAGE } from "../driverGpsMonitor.constants";
import { toDriverViewModels } from "../driverGpsMonitor.schema";
import type { DriverGpsDriver, DriverGpsFixture } from "../driverGpsMonitor.types";

export class DriverGpsMonitorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriverGpsMonitorError";
  }
}

export async function getDriverGps(branchId: number, allowedBranchIds: number[]): Promise<DriverGpsDriver[]> {
  if (!USE_MOCK) throw new DriverGpsMonitorError(DRIVER_GPS_API_BLOCKED_MESSAGE);
  if (!allowedBranchIds.includes(branchId)) throw new DriverGpsMonitorError("Chi nhánh không thuộc phạm vi được cấp.");

  // Common envelope only; data remains a UI fixture and is not a production GPS DTO.
  const fixtureResponse: ApiSuccessResponse<DriverGpsFixture[]> = {
    success: true,
    message: "Fixture UI tổng hợp — không phải response API GPS",
    data: driverGpsMonitorFixtures.filter((fixture) => fixture.branch_id === branchId),
    meta: { timestamp: new Date().toISOString() },
  };
  return toDriverViewModels(fixtureResponse.data, [branchId]);
}
