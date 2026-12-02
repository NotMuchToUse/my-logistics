import { lazy, Suspense, useMemo } from "react";
import { AlertCircle, Clock3, LocateFixed, MapPinned, RefreshCw, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { getScopeKey, useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { DriverGpsDriverList, DriverGpsSelectedSummary } from "../components/DriverGpsDriverList";
import "../driverGpsMonitor.css";
import { isValidCoordinate, searchDrivers } from "../driverGpsMonitor.schema";
import { useDriverGpsMonitor } from "../hooks/useDriverGpsMonitor";

const DriverGpsMap = lazy(() => import("../components/DriverGpsMap").then((module) => ({ default: module.DriverGpsMap })));

function PageHeading() {
  return (
    <header className="space-y-1">
      <h1 id="driver-gps-title" className="text-2xl font-semibold tracking-tight">Giám sát GPS tài xế</h1>
      <p className="text-sm text-muted-foreground">Theo dõi vị trí và thông tin hoạt động của tài xế thuộc chi nhánh đang quản lý.</p>
    </header>
  );
}

export function DriverGpsMonitorPage() {
  const userId = useAuthStore((state) => state.user?.public_id ?? "unknown");
  const scopes = useBranchScopeStore((state) => state.scopes);
  const activeScope = useBranchScopeStore((state) => state.activeScope);
  const allowedBranchIds = useMemo(() => scopes.flatMap((scope) => scope.branch_id === null ? [] : [scope.branch_id]), [scopes]);
  const branchId = activeScope?.branch_id ?? null;
  const isHqScope = activeScope?.scope_type === "hq_all";
  const isBranchInScope = branchId !== null && allowedBranchIds.includes(branchId);

  if (!activeScope || (!isHqScope && !isBranchInScope)) {
    return (
      <section className="space-y-5" aria-labelledby="driver-gps-title">
        <PageHeading />
        <div role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">Chọn một chi nhánh hoặc bưu cục được cấp trong bộ chọn phạm vi để xem vị trí tài xế.</div>
      </section>
    );
  }

  const scopeIdentity = `${userId}:${getScopeKey(activeScope)}`;
  const branchLabel = isHqScope
    ? "Toàn hệ thống"
    : activeScope.branch_name ?? `Chi nhánh #${branchId}`;
  return <DriverGpsMonitorContent key={scopeIdentity} branchId={branchId} allowedBranchIds={allowedBranchIds} branchLabel={branchLabel} />;
}

function DriverGpsMonitorContent({ branchId, allowedBranchIds, branchLabel }: { branchId: number | null; allowedBranchIds: number[]; branchLabel: string }) {
  const monitor = useDriverGpsMonitor({ branchId, allowedBranchIds, enabled: true });
  const visibleDrivers = useMemo(() => searchDrivers(monitor.drivers, monitor.query), [monitor.drivers, monitor.query]);
  const locatedCount = visibleDrivers.filter((driver) => isValidCoordinate(driver.latitude, driver.longitude)).length;
  const selectedDriver = visibleDrivers.find((driver) => driver.driver_id === monitor.selectedDriverId) ?? null;
  const selectDriver = monitor.setSelectedDriverId;

  return (
    <main className="space-y-5" aria-labelledby="driver-gps-title">
      <PageHeading />
      {monitor.error && <div role="alert" className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{monitor.error}</span></div>}
      {monitor.error && monitor.lastUpdated && <p role="status" className="text-xs text-muted-foreground">Đang giữ dữ liệu từ lần tải thành công lúc {monitor.lastUpdated.toLocaleTimeString("vi-VN")}; vị trí có thể đã cũ.</p>}
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><p className="text-xs text-muted-foreground">Phạm vi đang chọn</p><p className="truncate text-sm font-medium">{branchLabel}</p></div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={monitor.query} onChange={(event) => monitor.setQuery(event.target.value)} placeholder="Tìm tên hoặc mã nhân viên" className="pl-9 sm:w-64" aria-label="Tìm tài xế" /></label>
          <Button type="button" variant="outline" onClick={monitor.refresh} disabled={monitor.refreshing}><RefreshCw className={`mr-2 h-4 w-4 ${monitor.refreshing ? "animate-spin" : ""}`} />Làm mới</Button>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2" aria-label="Tổng quan GPS">
        <Card><CardHeader className="flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Tài xế trong danh sách</CardTitle><Users className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><p className="text-2xl font-semibold tabular-nums">{visibleDrivers.length}</p><p className="text-xs text-muted-foreground">Trong phạm vi đang chọn</p></CardContent></Card>
        <Card><CardHeader className="flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Có tọa độ GPS hợp lệ</CardTitle><MapPinned className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><p className="text-2xl font-semibold tabular-nums">{locatedCount}</p><p className="text-xs text-muted-foreground">Dữ liệu vị trí trực tuyến từ thiết bị tài xế</p></CardContent></Card>
      </section>

      <section className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(260px,0.8fr)]" aria-label="Bản đồ và thông tin GPS">
        <Card className="min-w-0 overflow-hidden"><CardHeader className="flex-row items-center justify-between space-y-0 pb-3"><div><CardTitle className="text-base">Bản đồ vị trí</CardTitle><p className="mt-1 text-xs text-muted-foreground">Vị trí GPS từ API · © OpenStreetMap</p></div><LocateFixed className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent className="p-0"><div className="driver-gps-map-wrap"><Suspense fallback={<div className="driver-gps-map flex items-center justify-center text-sm text-muted-foreground">Đang tải bản đồ…</div>}><DriverGpsMap key={branchId ?? "hq-all"} drivers={visibleDrivers} selectedDriverId={monitor.selectedDriverId} onSelect={selectDriver} /></Suspense></div></CardContent></Card>
        <Card><CardHeader className="pb-3"><CardTitle className="text-base">Thông tin tài xế</CardTitle></CardHeader><CardContent className="space-y-4"><DriverGpsSelectedSummary driver={selectedDriver} /><div className="rounded-md border border-dashed p-3"><p className="text-sm font-medium">Ca làm việc</p><p className="mt-1 text-sm text-muted-foreground">Chưa có dữ liệu ca làm việc</p></div><div className="space-y-2 text-xs text-muted-foreground"><p>Đơn đang lấy: Chưa có dữ liệu</p><p>Đơn đang giao: Chưa có dữ liệu</p></div><div className="flex items-center gap-2 border-t pt-3 text-xs text-muted-foreground"><Clock3 className="h-4 w-4" /><span>Cập nhật gần nhất: {monitor.lastUpdated?.toLocaleTimeString("vi-VN") ?? "Chưa có"}</span></div><p className="text-xs text-muted-foreground">Dữ liệu tự làm mới mỗi 30 giây khi tab đang hiển thị.</p></CardContent></Card>
      </section>

      <section className="space-y-3"><div><h2 className="text-lg font-semibold">Danh sách tài xế</h2><p className="text-sm text-muted-foreground">Chọn một dòng để xem vị trí trên bản đồ.</p></div>{monitor.loading ? <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">Đang tải dữ liệu GPS…</div> : <DriverGpsDriverList drivers={visibleDrivers} selectedDriverId={monitor.selectedDriverId} onSelect={selectDriver} />}</section>
    </main>
  );
}
