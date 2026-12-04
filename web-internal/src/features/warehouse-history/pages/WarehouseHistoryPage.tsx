import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FileClock, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { getScopeKey, useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import {
  hasHistoryScope,
  INITIAL_FILTERS,
  RECEIPT_STATUSES,
  RECEIPT_TYPES,
  canUnlock,
  manifestType,
  type HistoryContext,
} from "../warehouse-history.model";
import { useWarehouseHistory } from "../hooks/useWarehouseHistory";
import { ReceiptItems, ReceiptStatus, ReceiptSummary } from "../components/ReceiptViews";
import { ManifestPreview } from "../components/ManifestPreview";
import { UnlockReceiptDialog } from "../components/UnlockReceiptDialog";

export function WarehouseHistoryPage() {
  const auth = useAuthStore();
  const scope = useBranchScopeStore();
  const activeScope = scope.activeScope;
  const valid = Boolean(
    activeScope
      && activeScope.branch_id === scope.activeBranchId
      && activeScope.warehouse_id === scope.activeWarehouseId
      && scope.scopes.some((item) => getScopeKey(item) === getScopeKey(activeScope)),
  );
  const isAdminPreview = auth.isAdminPreview();
  const context: HistoryContext = {
    authenticated: auth.isAuthenticated && Boolean(auth.token) && Boolean(auth.user),
    can_read: auth.hasPermission("warehouse.read"),
    roles: isAdminPreview ? [...auth.roles, "branch_manager"] : auth.roles,
    branch_id: valid ? scope.activeBranchId : null,
    warehouse_id: valid ? scope.activeWarehouseId : null,
    demo_scope: valid && ["hq_all", "branch", "post_office", "warehouse", "region_center"].includes(activeScope?.scope_type ?? ""),
    unlock_capability: isAdminPreview || (auth.roles.includes("branch_manager") && auth.hasPermission("warehouse.dispatch")),
    scope_type: valid ? activeScope?.scope_type : undefined,
  };
  return <WarehouseHistoryScreen key={JSON.stringify([auth.token, auth.user?.public_id, context, activeScope])} context={context} />;
}

export function WarehouseHistoryScreen({ context }: { context: HistoryContext }) {
  const { publicId } = useParams();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [preview, setPreview] = useState(false);
  const [unlock, setUnlock] = useState(false);
  const result = useWarehouseHistory(context, filters, publicId);
  const receipt = result.receipt;
  const pagination = result.list?.meta.pagination;
  const setFilter = (key: keyof typeof filters, value: string) => setFilters((current) => ({
    ...current,
    [key]: value,
    ...(key === "branch_id" ? { warehouse_id: "" } : {}),
    page: 1,
  }));

  if (!context.authenticated || !context.can_read || !hasHistoryScope(context)) {
    return <p role="alert">Bạn chưa có phiên đăng nhập, quyền xem kho hoặc phạm vi chi nhánh hợp lệ.</p>;
  }

  return (
    <section className="min-w-0 space-y-4 text-sm">
      <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
        <FileClock aria-hidden className="h-6 w-6 shrink-0" />
        Lịch sử nhập/xuất kho
      </h1>
      {publicId ? (
        <Link className="inline-block underline" to="/warehouse-history">Quay lại danh sách</Link>
      ) : (
        <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-3">
          {context.scope_type === "hq_all" && (
            <label>
              Mã chi nhánh
              <Input type="number" min="1" value={filters.branch_id ?? ""} onChange={(event) => setFilter("branch_id", event.target.value)} placeholder="Tất cả chi nhánh" />
            </label>
          )}
          <label>Mã phiếu<Input value={filters.receipt_code} onChange={(event) => setFilter("receipt_code", event.target.value)} placeholder="Tìm mã phiếu" /></label>
          <label>
            Loại phiếu
            <select className="mt-1 h-10 w-full rounded-md border bg-background px-2" value={filters.receipt_type} onChange={(event) => setFilter("receipt_type", event.target.value)}>
              <option value="">Tất cả</option>
              {Object.entries(RECEIPT_TYPES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>
            Trạng thái
            <select className="mt-1 h-10 w-full rounded-md border bg-background px-2" value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
              <option value="">Tất cả</option>
              {Object.entries(RECEIPT_STATUSES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>Kho<Input type="number" min="1" disabled={context.warehouse_id !== null} value={context.warehouse_id ?? filters.warehouse_id} onChange={(event) => setFilter("warehouse_id", event.target.value)} placeholder="Kho trong phạm vi" /></label>
          <label>Từ ngày<Input type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => setFilter("from", event.target.value)} /></label>
          <label>Đến ngày<Input type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => setFilter("to", event.target.value)} /></label>
          <Button variant="outline" onClick={() => setFilters(INITIAL_FILTERS)}>Xóa bộ lọc</Button>
        </div>
      )}

      {result.loading && <p role="status" className="animate-pulse rounded-md bg-muted p-6">Đang tải dữ liệu…</p>}
      {result.error && <div role="alert" className="space-y-2 rounded-md border p-4"><p>{result.error}</p><Button variant="outline" onClick={result.refetch}>Tải lại</Button></div>}

      {receipt && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="break-all font-mono font-medium">{receipt.receipt_code}</h2>
            <ReceiptStatus receipt={receipt} />
            {manifestType(receipt) && <Button variant="outline" onClick={() => setPreview(true)}><Printer className="mr-2 h-4 w-4" />Xem trước / in bảng kê</Button>}
            {canUnlock(receipt, context) && <Button onClick={() => setUnlock(true)}>Mở khóa phiếu</Button>}
          </div>
          <ReceiptSummary receipt={receipt} />
          <ReceiptItems receipt={receipt} />
        </>
      )}

      {result.list && (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="bg-muted"><tr>{["Mã phiếu", "Loại phiếu", "Chi nhánh", "Kho", "Kho đích", "Vận đơn", "Túi", "Gram", "Trạng thái", "Tạo lúc", "Chốt lúc", "Thao tác"].map((label) => <th key={label} className="p-3">{label}</th>)}</tr></thead>
              <tbody>
                {result.list.data.map((item) => (
                  <tr key={item.public_id} className="border-t">
                    <td className="p-3 font-mono text-xs font-medium">{item.receipt_code}</td>
                    <td className="p-3">{RECEIPT_TYPES[item.receipt_type]}</td>
                    <td className="p-3">{item.branch_name ?? "—"}</td>
                    <td className="p-3">{item.warehouse_name ?? "—"}</td>
                    <td className="p-3">{item.target_warehouse_name ?? "—"}</td>
                    {[item.total_shipments, item.total_bags, item.total_weight_gram].map((value, index) => <td key={index} className="p-3 text-right tabular-nums">{value.toLocaleString("vi-VN")}</td>)}
                    <td className="p-3"><ReceiptStatus receipt={item} /></td>
                    <td className="p-3">{item.created_at ?? "—"}</td>
                    <td className="p-3">{item.confirmed_at ?? "—"}</td>
                    <td className="p-3"><Link className="underline" to={`/warehouse-history/${item.public_id}`}>Xem chi tiết</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!result.list.data.length && <p className="p-6 text-center">Không có phiếu phù hợp.</p>}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <span>{pagination?.total} phiếu · Trang {filters.page}/{Math.max(1, pagination?.total_pages ?? 1)}</span>
            <Button variant="outline" disabled={filters.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Trước</Button>
            <Button variant="outline" disabled={filters.page >= (pagination?.total_pages ?? 0)} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Sau</Button>
          </div>
        </>
      )}

      {preview && receipt && <ManifestPreview receipt={receipt} onClose={() => setPreview(false)} />}
      {unlock && receipt && <UnlockReceiptDialog key={receipt.version} receipt={receipt} context={context} onClose={() => setUnlock(false)} onRefresh={result.refetch} />}
    </section>
  );
}
