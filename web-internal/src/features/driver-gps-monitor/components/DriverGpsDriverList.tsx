import { MapPin, Navigation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isValidCoordinate } from "../driverGpsMonitor.schema";
import type { DriverGpsDriver } from "../driverGpsMonitor.types";

interface DriverGpsDriverListProps {
  drivers: DriverGpsDriver[];
  selectedDriverId: string | null;
  onSelect: (driverId: string) => void;
}

function display(value: number | null, suffix = ""): string {
  return value === null ? "—" : `${value}${suffix}`;
}

export function DriverGpsDriverList({ drivers, selectedDriverId, onSelect }: DriverGpsDriverListProps) {
  if (drivers.length === 0) return <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">Không có tài xế phù hợp trong phạm vi chi nhánh này.</div>;
  return (
    <div className="driver-gps-table-wrap overflow-x-auto rounded-md border">
      <table className="w-full min-w-[940px] text-left text-sm">
        <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
          <tr>{["Tài xế", "Mã nhân viên", "Vai trò", "Dữ liệu GPS", "Tốc độ", "Pin", "Đơn lấy", "Đơn giao", "Ca làm việc", "Ghi nhận GPS", "Vị trí"].map((heading) => <th key={heading} className="whitespace-nowrap px-3 py-3 font-medium">{heading}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {drivers.map((driver) => {
            const hasGps = isValidCoordinate(driver.latitude, driver.longitude);
            return (
              <tr key={driver.driver_id} className={selectedDriverId === driver.driver_id ? "bg-primary/5" : "hover:bg-muted/30"}>
                <td className="whitespace-nowrap px-3 py-3 font-medium">{driver.full_name}</td>
                <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{driver.employee_code}</td>
                <td className="whitespace-nowrap px-3 py-3">{driver.role_label ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-3"><span className={hasGps ? "rounded-full bg-emerald-100 px-2 py-1 text-xs text-emerald-800" : "rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground"}>{hasGps ? "Có tọa độ" : "Chưa có GPS"}</span></td>
                <td className="whitespace-nowrap px-3 py-3 tabular-nums">{display(driver.speed_kmh, " km/h")}</td>
                <td className="whitespace-nowrap px-3 py-3 tabular-nums">{display(driver.battery_percent, "%")}</td>
                <td className="px-3 py-3 text-muted-foreground">Chưa có dữ liệu</td>
                <td className="px-3 py-3 text-muted-foreground">Chưa có dữ liệu</td>
                <td className="px-3 py-3 text-muted-foreground">Chưa có dữ liệu ca làm việc</td>
                <td className="whitespace-nowrap px-3 py-3">{driver.recorded_at ? new Date(driver.recorded_at).toLocaleString("vi-VN") : "—"}</td>
                <td className="px-3 py-3"><Button type="button" variant="outline" size="sm" disabled={!hasGps} aria-label={`Xem vị trí của ${driver.full_name}`} onClick={() => onSelect(driver.driver_id)}><MapPin className="mr-1 h-4 w-4" />Vị trí</Button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function DriverGpsSelectedSummary({ driver }: { driver: DriverGpsDriver | null }) {
  return (
    <div className="flex min-h-16 items-center gap-3 rounded-md border bg-background p-3">
      <span className="rounded-md bg-primary/10 p-2 text-primary"><Navigation className="h-4 w-4" /></span>
      {driver ? <div className="min-w-0"><p className="truncate text-sm font-medium">{driver.full_name}</p><p className="text-xs text-muted-foreground">{isValidCoordinate(driver.latitude, driver.longitude) ? `${driver.latitude}, ${driver.longitude}` : "Chưa có tọa độ GPS hợp lệ"}</p></div> : <p className="text-sm text-muted-foreground">Chọn tài xế trong danh sách hoặc trên bản đồ.</p>}
    </div>
  );
}
