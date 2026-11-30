import type { DriverGpsDriver } from "./driverGpsMonitor.types";

export function createDriverGpsPopupContent(driver: DriverGpsDriver): HTMLElement {
  const root = document.createElement("div");
  root.className = "gps-popup";
  const title = document.createElement("strong");
  title.textContent = driver.full_name;
  root.append(title);
  const lines = [
    `Mã nhân viên: ${driver.employee_code}`,
    `Tọa độ: ${driver.latitude}, ${driver.longitude}`,
    `Tốc độ: ${driver.speed_kmh === null ? "Chưa có dữ liệu" : `${driver.speed_kmh} km/h`}`,
    `Pin: ${driver.battery_percent === null ? "Chưa có dữ liệu" : `${driver.battery_percent}%`}`,
    `Ghi nhận: ${driver.recorded_at ? new Date(driver.recorded_at).toLocaleString("vi-VN") : "Chưa có dữ liệu"}`,
  ];
  for (const line of lines) {
    const row = document.createElement("div");
    row.textContent = line;
    root.append(row);
  }
  return root;
}
