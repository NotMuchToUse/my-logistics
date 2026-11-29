import { describe, expect, it } from "vitest";
import { driverGpsFixtureSchema, isValidCoordinate, searchDrivers, toDriverViewModel, toDriverViewModels } from "../driverGpsMonitor.schema";
import type { DriverGpsDriver, DriverGpsFixture } from "../driverGpsMonitor.types";

const fixture: DriverGpsFixture = {
  driver_id: "demo-1", branch_id: 3, full_name: "Tài xế Mẫu", employee_code: "DEMO-01", role_label: null,
  gps_logs: [
    { latitude: 1, longitude: 1, speed_kmh: 12, battery_percent: 75, recorded_at: "2026-11-29T08:00:00+07:00" },
    { latitude: 0, longitude: "0", speed_kmh: 0, battery_percent: 0, recorded_at: "2026-11-29T08:02:00+07:00" },
    { latitude: 99, longitude: 1, speed_kmh: 50, battery_percent: 40, recorded_at: "2026-11-29T08:03:00+07:00" },
    { latitude: 200, longitude: 2, speed_kmh: -1, battery_percent: 101, recorded_at: "2026-11-29T08:04:00+07:00" },
    { latitude: 2, longitude: 2, speed_kmh: 30, battery_percent: 80, recorded_at: "2026-11-29T08:05:00" },
  ],
};

describe("driver GPS mapping", () => {
  it("accepts coordinate edges and zero while rejecting invalid coordinates", () => {
    expect(isValidCoordinate(0, 0)).toBe(true);
    expect(isValidCoordinate(-90, 180)).toBe(true);
    expect(isValidCoordinate(90.01, 0)).toBe(false);
    expect(isValidCoordinate(0, -181)).toBe(false);
    expect(isValidCoordinate(Number.NaN, 1)).toBe(false);
    expect(isValidCoordinate(null, 1)).toBe(false);
  });

  it("chooses newest valid recorded_at instead of arrival order or created time", () => {
    const driver = toDriverViewModel(fixture);
    expect(driver.latitude).toBe(0);
    expect(driver.longitude).toBe(0);
    expect(driver.recorded_at).toBe("2026-11-29T08:02:00+07:00");
    expect(driver.speed_kmh).toBe(0);
    expect(driver.battery_percent).toBe(0);
  });

  it("returns a no-GPS driver when all records are invalid or missing", () => {
    expect(toDriverViewModel({ ...fixture, gps_logs: [] }).recorded_at).toBeNull();
    expect(toDriverViewModel({ ...fixture, gps_logs: [fixture.gps_logs[2]] }).latitude).toBeNull();
  });

  it("ignores undefined, blank, NaN, infinite, null and out-of-range coordinates without turning them into zero", () => {
    const invalidLogs = [
      { longitude: 108, speed_kmh: null, battery_percent: null, recorded_at: "2026-11-29T08:08:00+07:00" },
      { latitude: "", longitude: "", speed_kmh: null, battery_percent: null, recorded_at: "2026-11-29T08:09:00+07:00" },
      { latitude: Number.NaN, longitude: 108, speed_kmh: null, battery_percent: null, recorded_at: "2026-11-29T08:10:00+07:00" },
      { latitude: 16, longitude: Number.POSITIVE_INFINITY, speed_kmh: null, battery_percent: null, recorded_at: "2026-11-29T08:11:00+07:00" },
      { latitude: null, longitude: 108, speed_kmh: null, battery_percent: null, recorded_at: "2026-11-29T08:12:00+07:00" },
    ];
    const driver = toDriverViewModel({ ...fixture, gps_logs: invalidLogs });
    expect(driver.latitude).toBeNull();
    expect(driver.longitude).toBeNull();
    expect(driver.recorded_at).toBeNull();
  });

  it("keeps the first valid record for equal timestamps and ignores invalid timestamps", () => {
    const tied = toDriverViewModel({
      ...fixture,
      gps_logs: [
        { ...fixture.gps_logs[0], recorded_at: "not-a-date" },
        { ...fixture.gps_logs[0], latitude: 10, longitude: 20, recorded_at: "2026-11-29T08:00:00+07:00" },
        { ...fixture.gps_logs[0], latitude: 30, longitude: 40, recorded_at: "2026-11-29T08:00:00+07:00" },
      ],
    });
    expect(tied.latitude).toBe(10);
    expect(tied.longitude).toBe(20);
  });

  it("keeps branch scope local and does not duplicate a driver's marker view", () => {
    const other = { ...fixture, driver_id: "demo-2", branch_id: 4 };
    const duplicate = { ...fixture, gps_logs: [{ latitude: 5, longitude: 5, speed_kmh: 3, battery_percent: 55, recorded_at: "2026-11-29T08:06:00+07:00" }] };
    const result = toDriverViewModels([fixture, duplicate, other], [3]);
    expect(result).toHaveLength(1);
    expect(result[0].branch_id).toBe(3);
    expect(result[0].latitude).toBe(5);
  });

  it("searches only by displayed name and employee code", () => {
    const driver = toDriverViewModel(fixture);
    expect(searchDrivers([driver], "demo-01")).toHaveLength(1);
    expect(searchDrivers([driver], "không có")).toEqual([]);
    expect(searchDrivers([], "")).toEqual([]);
  });

  it("treats null and invalid speed or battery as unavailable instead of zero", () => {
    const invalidMetrics = toDriverViewModel({ ...fixture, gps_logs: [{ ...fixture.gps_logs[0], speed_kmh: -3, battery_percent: 105 }] });
    expect(invalidMetrics.speed_kmh).toBeNull();
    expect(invalidMetrics.battery_percent).toBeNull();
    const missingMetrics = toDriverViewModel({
      ...fixture,
      gps_logs: [{ latitude: 0, longitude: 0, recorded_at: "2026-11-29T08:10:00+07:00" }],
    });
    expect(missingMetrics.speed_kmh).toBeNull();
    expect(missingMetrics.battery_percent).toBeNull();
  });

  it("does not infer work status or order counts from GPS fields", () => {
    const driver = toDriverViewModel({ ...fixture, gps_logs: [fixture.gps_logs[1]] });
    expect(driver).not.toHaveProperty("working_status");
    expect(driver).not.toHaveProperty("pickup_count");
    expect(driver).not.toHaveProperty("delivery_count");
  });

  it("supports an empty driver collection", () => {
    const empty: DriverGpsDriver[] = [];
    expect(searchDrivers(empty, "anything")).toEqual([]);
  });

  it("rejects malformed fixture structure rather than inventing missing driver identity or timestamp fields", () => {
    expect(driverGpsFixtureSchema.safeParse({ ...fixture, gps_logs: [{ latitude: 0, longitude: 0 }] }).success).toBe(false);
    expect(driverGpsFixtureSchema.safeParse({ ...fixture, driver_id: "", gps_logs: [] }).success).toBe(false);
  });

  it("keeps separate drivers with the same coordinates as separate map entries", () => {
    const sameLocation = { ...fixture, gps_logs: [{ ...fixture.gps_logs[0], latitude: 0, longitude: 0 }] };
    const other = { ...sameLocation, driver_id: "demo-2", full_name: "Driver Two" };
    expect(toDriverViewModels([sameLocation, other], [3])).toHaveLength(2);
  });
});
