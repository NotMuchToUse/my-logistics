export interface DriverGpsLog {
  latitude?: number | string | null;
  longitude?: number | string | null;
  speed_kmh?: number | string | null;
  battery_percent?: number | null;
  recorded_at: string;
}

export interface DriverGpsFixture {
  driver_id: string;
  branch_id: number;
  full_name: string;
  employee_code: string;
  role_label: string | null;
  gps_logs: DriverGpsLog[];
}

export interface DriverGpsDriver {
  driver_id: string;
  branch_id: number;
  full_name: string;
  employee_code: string;
  role_label: string | null;
  latitude: number | null;
  longitude: number | null;
  speed_kmh: number | null;
  battery_percent: number | null;
  recorded_at: string | null;
}
