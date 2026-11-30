import { useId, useRef, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Eye, RotateCcw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { useSystemLogsSettings } from "../hooks/useSystemLogsSettings.ts";
import { demoAuditLogQuerySchema } from "../schemas/system-logs-settings.schema.ts";
import type { DemoServiceResult } from "../types/system-logs-settings.types.ts";
import { JsonDiffViewer } from "./JsonDiffViewer.tsx";

type AuditController = Pick<
  ReturnType<typeof useSystemLogsSettings>,
  | "isDemoMode"
  | "contextStatus"
  | "lifecycleId"
  | "canReadLogs"
  | "audit"
  | "setAuditFilters"
  | "setAuditPage"
  | "setAuditPageSize"
  | "refreshAudit"
  | "openAuditDetail"
  | "closeAuditDetail"
>;

export interface AuditLogsTabProps {
  controller: AuditController;
}

type Failure = Exclude<DemoServiceResult<never>, { status: "success" }>;
type AuditDraft = {
  user_id: string;
  action: string;
  table_name: string;
  record_id: string;
  from: string;
  to: string;
};

const emptyDraft: AuditDraft = {
  user_id: "", action: "", table_name: "", record_id: "", from: "", to: "",
};

function draftFromFilters(filters: AuditController["audit"]["filters"]): AuditDraft {
  return {
    user_id: filters.user_id?.toString() ?? "",
    action: filters.action ?? "",
    table_name: filters.table_name ?? "",
    record_id: filters.record_id?.toString() ?? "",
    from: filters.from ?? "",
    to: filters.to ?? "",
  };
}

const actionClasses = new Map([
  ["CREATE", "border-emerald-200 bg-emerald-50 text-emerald-700"],
  ["UPDATE", "border-amber-200 bg-amber-50 text-amber-800"],
  ["DELETE", "border-red-200 bg-red-50 text-red-700"],
  ["APPROVE", "border-blue-200 bg-blue-50 text-blue-700"],
  ["LOGIN", "border-violet-200 bg-violet-50 text-violet-700"],
]);

function ActionBadge({ action }: { action: string }) {
  return <Badge variant="outline" className={actionClasses.get(action) ?? ""}>{action}</Badge>;
}

function failureMessage(failure: Failure): string {
  if (failure.status === "forbidden") return "Bạn không có quyền xem nhật ký kiểm toán.";
  if (failure.status === "validation") return "Dữ liệu yêu cầu không hợp lệ.";
  return failure.reason === "real-mode"
    ? "Chế độ dữ liệu thật chưa khả dụng."
    : "Phiên Demo không còn khả dụng. Vui lòng thử lại.";
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Không rõ"
    : `${new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "medium",
        timeZone: "UTC",
      }).format(date)} UTC`;
}

function parseId(value: string): number | undefined {
  const text = value.trim();
  if (!text) return undefined;
  return /^\d+$/.test(text) ? Number(text) : Number.NaN;
}

function textValue(value: string): string | undefined {
  const text = value.trim();
  return text || undefined;
}

export function AuditLogsTab({ controller }: AuditLogsTabProps) {
  const {
    audit, canReadLogs, contextStatus, isDemoMode, lifecycleId, setAuditFilters,
    setAuditPage, setAuditPageSize, refreshAudit, openAuditDetail, closeAuditDetail,
  } = controller;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [message, setMessage] = useState<{ owner: typeof refreshAudit; text: string } | null>(null);
  const available = isDemoMode && contextStatus === "ready" && canReadLogs && lifecycleId !== null;
  const [draftState, setDraftState] = useState(() => ({
    owner: lifecycleId,
    values: available ? draftFromFilters(audit.filters) : emptyDraft,
  }));
  let draft = draftState.values;
  if (draftState.owner !== lifecycleId) {
    // Discard the previous lifecycle's draft before React commits this render.
    draft = available ? draftFromFilters(audit.filters) : emptyDraft;
    setDraftState({ owner: lifecycleId, values: draft });
  }
  const detail = available ? audit.detail.data : null;
  const currentMessage = message?.owner === refreshAudit ? message.text : null;
  const displayError = currentMessage ??
    (audit.error ? failureMessage(audit.error) : audit.detail.error ? failureMessage(audit.detail.error) : null);

  function changeDraft(field: keyof AuditDraft, value: string): void {
    if (!available || lifecycleId === null) return;
    setDraftState((current) => current.owner === lifecycleId
      ? { ...current, values: { ...current.values, [field]: value } }
      : current);
  }

  function reportFailure(result: DemoServiceResult<unknown>): void {
    setMessage(result.status === "success" ? null : { owner: refreshAudit, text: failureMessage(result) });
  }

  function submitFilters(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!available || lifecycleId === null) return;
    const parsed = demoAuditLogQuerySchema.safeParse({
      page: 1,
      per_page: audit.filters.per_page,
      user_id: parseId(draft.user_id),
      action: textValue(draft.action),
      table_name: textValue(draft.table_name),
      record_id: parseId(draft.record_id),
      from: textValue(draft.from),
      to: textValue(draft.to),
    });
    if (!parsed.success) {
      setMessage({ owner: refreshAudit, text: parsed.error.issues.map((issue) => issue.message).join(" ") });
      return;
    }
    reportFailure(setAuditFilters({
      user_id: parsed.data.user_id,
      action: parsed.data.action,
      table_name: parsed.data.table_name,
      record_id: parsed.data.record_id,
      from: parsed.data.from,
      to: parsed.data.to,
    }));
  }

  function resetFilters(): void {
    if (!available || lifecycleId === null) return;
    const result = setAuditFilters({
      user_id: undefined, action: undefined, table_name: undefined,
      record_id: undefined, from: undefined, to: undefined,
    });
    if (result.status === "success") {
      setDraftState((current) => current.owner === lifecycleId
        ? { ...current, values: emptyDraft }
        : current);
    }
    reportFailure(result);
  }

  const pagination = audit.data?.pagination;

  return (
    <section className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight">Nhật ký kiểm toán</h2>
          <p className="mt-1 text-sm text-muted-foreground">Tra cứu lịch sử thao tác trong dữ liệu mô phỏng.</p>
        </div>
        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">DEMO — dữ liệu giả lập</Badge>
      </div>

      {!available ? (
        <div role="status" className="rounded-md border bg-muted/30 p-5 text-sm text-muted-foreground">
          {!isDemoMode ? "Chế độ dữ liệu thật chưa khả dụng." : contextStatus !== "ready" || lifecycleId === null ? "Phiên Demo chưa sẵn sàng." : "Bạn không có quyền xem nhật ký kiểm toán."}
        </div>
      ) : (
        <>
          <form onSubmit={submitFilters} className="space-y-4 rounded-lg border bg-card p-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor={`${id}-user`} className="text-sm font-medium">User ID</label>
                <Input id={`${id}-user`} name="user_id" inputMode="numeric" value={draft.user_id} onChange={(event) => changeDraft("user_id", event.target.value)} placeholder="ID người thực hiện" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${id}-action`} className="text-sm font-medium">Hành động</label>
                <select id={`${id}-action`} name="action" value={draft.action} onChange={(event) => changeDraft("action", event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="">Tất cả</option>
                  {["CREATE", "UPDATE", "DELETE", "APPROVE", "LOGIN"].map((action) => <option key={action} value={action}>{action}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${id}-table`} className="text-sm font-medium">Tên bảng</label>
                <Input id={`${id}-table`} name="table_name" maxLength={100} value={draft.table_name} onChange={(event) => changeDraft("table_name", event.target.value)} placeholder="Tên bảng Demo" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${id}-record`} className="text-sm font-medium">Record ID</label>
                <Input id={`${id}-record`} name="record_id" inputMode="numeric" value={draft.record_id} onChange={(event) => changeDraft("record_id", event.target.value)} placeholder="ID bản ghi" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${id}-from`} className="text-sm font-medium">Từ ngày</label>
                <Input id={`${id}-from`} name="from" type="date" value={draft.from} onChange={(event) => changeDraft("from", event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${id}-to`} className="text-sm font-medium">Đến ngày</label>
                <Input id={`${id}-to`} name="to" type="date" value={draft.to} onChange={(event) => changeDraft("to", event.target.value)} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit"><Search aria-hidden="true" className="h-4 w-4" />Tìm kiếm</Button>
              <Button type="button" variant="outline" onClick={resetFilters}><RotateCcw aria-hidden="true" className="h-4 w-4" />Đặt lại bộ lọc</Button>
            </div>
          </form>

          {displayError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              {displayError}
            </div>
          )}
          {audit.detail.loading && <div role="status" className="text-sm text-muted-foreground">Đang tải chi tiết Demo...</div>}
          {audit.loading ? (
            <div role="status" className="rounded-md border p-6 text-center text-sm text-muted-foreground">Đang tải nhật ký Demo...</div>
          ) : audit.error ? null : audit.empty ? (
            <div role="status" className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Không tìm thấy nhật ký phù hợp.</div>
          ) : audit.data ? (
            <Table className="min-w-[66rem]">
              <TableCaption className="sr-only">Danh sách nhật ký kiểm toán Demo</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">ID</TableHead>
                  <TableHead scope="col">Thời gian</TableHead>
                  <TableHead scope="col">Người thực hiện</TableHead>
                  <TableHead scope="col">Hành động</TableHead>
                  <TableHead scope="col">Tên bảng</TableHead>
                  <TableHead scope="col">Record ID</TableHead>
                  <TableHead scope="col">Scope Demo</TableHead>
                  <TableHead scope="col">Chi tiết</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {audit.data.items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.id}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatTime(row.created_at)}</TableCell>
                    <TableCell>{row.actor ? `${row.actor.label} (#${row.actor.id})` : "Không rõ"}</TableCell>
                    <TableCell><ActionBadge action={row.action} /></TableCell>
                    <TableCell className="break-all font-mono text-xs">{row.table_name}</TableCell>
                    <TableCell>{row.record_id ?? "—"}</TableCell>
                    <TableCell>{row.scope.label}</TableCell>
                    <TableCell>
                      <Button type="button" variant="outline" size="sm" aria-label={`Xem chi tiết nhật ký ${row.id}`} onClick={(event) => {
                        triggerRef.current = event.currentTarget;
                        reportFailure(openAuditDetail(row.id));
                      }}>
                        <Eye aria-hidden="true" className="h-4 w-4" />Chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}

          {pagination && !audit.error && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>Tổng số: {pagination.total} bản ghi</span>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor={`${id}-page-size`}>Số dòng</label>
                <select id={`${id}-page-size`} value={audit.filters.per_page} onChange={(event) => reportFailure(setAuditPageSize(Number(event.target.value)))} className="h-9 rounded-md border border-input bg-background px-2">
                  {[5, 10, 20, 30, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
                <Button type="button" variant="outline" size="icon" aria-label="Trang trước" disabled={audit.loading || pagination.page <= 1} onClick={() => reportFailure(setAuditPage(pagination.page - 1))}><ChevronLeft aria-hidden="true" className="h-4 w-4" /></Button>
                <span aria-live="polite">Trang {pagination.total_pages === 0 ? 0 : pagination.page} / {pagination.total_pages}</span>
                <Button type="button" variant="outline" size="icon" aria-label="Trang tiếp theo" disabled={audit.loading || pagination.page >= pagination.total_pages} onClick={() => reportFailure(setAuditPage(pagination.page + 1))}><ChevronRight aria-hidden="true" className="h-4 w-4" /></Button>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog open={detail !== null} onOpenChange={(open) => {
        if (!open && available) reportFailure(closeAuditDetail());
      }}>
        <DialogContent className="max-w-5xl min-w-0" onCloseAutoFocus={(event) => {
          event.preventDefault();
          const trigger = triggerRef.current;
          if (trigger?.isConnected && !trigger.disabled) trigger.focus();
          else headingRef.current?.focus();
        }}>
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle>Chi tiết nhật ký Demo #{detail.id}</DialogTitle>
                <DialogDescription>Thông tin giả lập và so sánh dữ liệu đã được xử lý trước khi hiển thị.</DialogDescription>
              </DialogHeader>
              <dl className="grid gap-3 rounded-md border bg-muted/20 p-4 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Thời gian</dt><dd>{formatTime(detail.created_at)}</dd></div>
                <div><dt className="text-muted-foreground">Người thực hiện</dt><dd>{detail.actor ? `${detail.actor.label} (#${detail.actor.id})` : "Không rõ"}</dd></div>
                <div><dt className="text-muted-foreground">Hành động</dt><dd><ActionBadge action={detail.action} /></dd></div>
                <div><dt className="text-muted-foreground">Tên bảng</dt><dd className="break-all font-mono">{detail.table_name}</dd></div>
                <div><dt className="text-muted-foreground">Record ID</dt><dd>{detail.record_id ?? "—"}</dd></div>
                <div><dt className="text-muted-foreground">Scope Demo</dt><dd>{detail.scope.label} ({detail.scope.id})</dd></div>
              </dl>
              <JsonDiffViewer oldValues={detail.old_values} newValues={detail.new_values} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
