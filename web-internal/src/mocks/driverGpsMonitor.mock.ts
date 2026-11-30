import type { DriverGpsFixture } from "@/features/driver-gps-monitor/driverGpsMonitor.types";

// Synthetic UI fixtures only. These are not API responses or production GPS records.
export const driverGpsMonitorFixtures: DriverGpsFixture[] = [
  { driver_id: "demo-driver-01", branch_id: 3, full_name: "Tài xế mẫu An", employee_code: "DEMO-DN-01", role_label: "Tài xế giao nhận", gps_logs: [
    { latitude: 16.0541, longitude: 108.2152, speed_kmh: 32, battery_percent: 76, recorded_at: "2026-11-29T08:25:00+07:00" },
    { latitude: 16.0612, longitude: 108.2203, speed_kmh: 0, battery_percent: 0, recorded_at: "2026-11-29T08:29:00+07:00" },
  ] },
  { driver_id: "demo-driver-02", branch_id: 3, full_name: "Tài xế mẫu Bình", employee_code: "DEMO-DN-02", role_label: "Tài xế trung chuyển", gps_logs: [
    { latitude: "16.0471", longitude: "108.2068", speed_kmh: "18.5", battery_percent: 100, recorded_at: "2026-11-29T08:27:00+07:00" },
    { latitude: 200, longitude: 108, speed_kmh: 90, battery_percent: 65, recorded_at: "2026-11-29T08:31:00+07:00" },
  ] },
  { driver_id: "demo-driver-03", branch_id: 3, full_name: "Tài xế mẫu Chi", employee_code: "DEMO-DN-03", role_label: null, gps_logs: [] },
  { driver_id: "demo-driver-04", branch_id: 4, full_name: "Tài xế mẫu Dũng", employee_code: "DEMO-ST-01", role_label: "Tài xế giao nhận", gps_logs: [
    { latitude: 16.105, longitude: 108.244, speed_kmh: null, battery_percent: null, recorded_at: "2026-11-29T08:28:00+07:00" },
  ] },
];
