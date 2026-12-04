import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/core/api/axiosClient", () => ({
  default: client,
  USE_MOCK: false,
}));

import { getDriverGps } from "../api/driverGpsMonitor.api";

beforeEach(() => {
  client.get.mockReset();
});

describe("driver GPS API adapter", () => {
  it("loads scoped latest GPS records from the monitoring endpoint", async () => {
    client.get.mockResolvedValue({
      data: {
        success: true,
        message: "ok",
        data: [{
          branch_id: 3,
          driver_id: 17,
          driver_code: "PDR001",
          driver_name: "Nguyễn Văn An",
          latitude: "10.0452",
          longitude: "105.7469",
          speed_kmh: "24.5",
          battery_level: 82,
          recorded_at: "2026-12-02T08:00:00+07:00",
        }],
        meta: {
          timestamp: "2026-12-02T08:00:00+07:00",
          pagination: { page: 1, per_page: 200, total: 1, total_pages: 1 },
        },
      },
    });

    await expect(getDriverGps(3, [3])).resolves.toEqual([{
      driver_id: "17",
      branch_id: 3,
      full_name: "Nguyễn Văn An",
      employee_code: "PDR001",
      role_label: null,
      latitude: 10.0452,
      longitude: 105.7469,
      speed_kmh: 24.5,
      battery_percent: 82,
      recorded_at: "2026-12-02T08:00:00+07:00",
    }]);
    expect(client.get).toHaveBeenCalledWith(
      "/api/v1/monitoring/driver-gps-logs",
      { params: { page: 1, per_page: 200, latest_only: true } },
    );
  });

  it("rejects a branch outside the locally granted scope before HTTP", async () => {
    await expect(getDriverGps(5, [3])).rejects.toThrow(
      "Chi nhánh không thuộc phạm vi được cấp.",
    );
    expect(client.get).not.toHaveBeenCalled();
  });
});
