import { z } from "zod";
import type { DriverGpsDriver, DriverGpsFixture, DriverGpsLog } from "./driverGpsMonitor.types";

interface ValidGpsSnapshot {
  latitude: number;
  longitude: number;
  speed_kmh: number | null;
  battery_percent: number | null;
  recorded_at: string;
}

const numeric = z.custom<number | string>((value) => typeof value === "number" || typeof value === "string").nullable();
const numericMeasurement = z.custom<number>((value) => typeof value === "number").nullable();

export const driverGpsLogSchema = z.object({
  latitude: numeric.optional(),
  longitude: numeric.optional(),
  speed_kmh: numeric.optional(),
  battery_percent: numericMeasurement.optional(),
  recorded_at: z.string(),
});

export const driverGpsFixtureSchema = z.object({
  driver_id: z.string().min(1),
  branch_id: z.number().int().positive(),
  full_name: z.string().min(1),
  employee_code: z.string().min(1),
  role_label: z.string().nullable(),
  gps_logs: z.array(driverGpsLogSchema),
});

function finiteNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isValidCoordinate(latitude: number | null | undefined, longitude: number | null | undefined): boolean {
  return latitude != null && longitude != null && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

function validLog(log: DriverGpsLog): ValidGpsSnapshot | null {
  const latitude = finiteNumber(log.latitude);
  const longitude = finiteNumber(log.longitude);
  const recordedTime = Date.parse(log.recorded_at);
  if (latitude === null || longitude === null || !isValidCoordinate(latitude, longitude) || !Number.isFinite(recordedTime) || !/(Z|[+-]\d{2}:?\d{2})$/i.test(log.recorded_at)) return null;
  const speed = finiteNumber(log.speed_kmh);
  const battery = log.battery_percent;
  return {
    latitude, longitude,
    speed_kmh: speed !== null && speed >= 0 ? speed : null,
    battery_percent: battery != null && Number.isInteger(battery) && battery >= 0 && battery <= 100 ? battery : null,
    recorded_at: log.recorded_at,
  };
}

export function toDriverViewModel(input: DriverGpsFixture): DriverGpsDriver {
  const fixture = driverGpsFixtureSchema.parse(input);
  let latest: ValidGpsSnapshot | null = null;
  for (const log of fixture.gps_logs) {
    const candidate = validLog(log);
    if (candidate && (!latest || Date.parse(candidate.recorded_at) > Date.parse(latest.recorded_at))) latest = candidate;
  }
  return {
    driver_id: fixture.driver_id,
    branch_id: fixture.branch_id,
    full_name: fixture.full_name,
    employee_code: fixture.employee_code,
    role_label: fixture.role_label,
    latitude: latest?.latitude ?? null,
    longitude: latest?.longitude ?? null,
    speed_kmh: latest?.speed_kmh ?? null,
    battery_percent: latest?.battery_percent ?? null,
    recorded_at: latest?.recorded_at ?? null,
  };
}

export function toDriverViewModels(fixtures: DriverGpsFixture[], allowedBranchIds: number[]): DriverGpsDriver[] {
  const allowed = new Set(allowedBranchIds);
  const grouped = new Map<string, DriverGpsFixture>();
  for (const fixture of fixtures) {
    if (!allowed.has(fixture.branch_id)) continue;
    const key = `${fixture.branch_id}:${fixture.driver_id}`;
    const existing = grouped.get(key);
    grouped.set(key, existing ? { ...existing, gps_logs: [...existing.gps_logs, ...fixture.gps_logs] } : fixture);
  }
  return [...grouped.values()].map(toDriverViewModel);
}

export function searchDrivers(drivers: DriverGpsDriver[], query: string): DriverGpsDriver[] {
  const normalized = query.trim().toLocaleLowerCase("vi");
  return normalized ? drivers.filter((driver) => `${driver.full_name} ${driver.employee_code}`.toLocaleLowerCase("vi").includes(normalized)) : drivers;
}
