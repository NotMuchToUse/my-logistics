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
import { demoErrorLogQuerySchema } from "../schemas/system-logs-settings.schema.ts";
import type { DemoErrorSeverity, DemoServiceResult } from "../types/system-logs-settings.types.ts";

type ErrorLogsController = Pick<
  ReturnType<typeof useSystemLogsSettings>,
  | "isDemoMode"
  | "contextStatus"
  | "lifecycleId"
  | "canReadLogs"
  | "errors"
  | "setErrorFilters"
  | "setErrorPage"
  | "setErrorPageSize"
  | "refreshErrors"
  | "openErrorDetail"
  | "closeErrorDetail"
>;

export interface SystemErrorLogsTabProps {
  controller: ErrorLogsController;
}

type Failure = Exclude<DemoServiceResult<never>, { status: "success" }>;
type ErrorDraft = {
  level: string;
  error_code: string;
  keyword: string;
  from: string;
  to: string;
};

const emptyDraft: ErrorDraft = {
  level: "", error_code: "", keyword: "", from: "", to: "",
};

function draftFromFilters(filters: ErrorLogsController["errors"]["filters"]): ErrorDraft {
  return {
    level: filters.level ?? "",
    error_code: filters.error_code ?? "",
    keyword: filters.keyword ?? "",
    from: filters.from ?? "",
    to: filters.to ?? "",
  };
}

const severityPresentation: Record<DemoErrorSeverity, { label: string; className: string }> = {
  warning: { label: "Warning", className: "border-amber-200 bg-amber-50 text-amber-800" },
  error: { label: "Error", className: "border-red-200 bg-red-50 text-red-700" },
  critical: { label: "Critical", className: "border-red-800 bg-red-800 text-white" },
};

function SeverityBadge({ level }: { level: DemoErrorSeverity }) {
  const { label, className } = severityPresentation[level];
  return <Badge variant="outline" className={className}>{label}</Badge>;
}

function failureMessage(failure: Failure): string {
  if (failure.status === "forbidden") return "Bạn không có quyền xem nhật ký lỗi kỹ thuật.";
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

function textValue(value: string): string | undefined {
  const text = value.trim();
  return text || undefined;
}

export function SystemErrorLogsTab({ controller }: SystemErrorLogsTabProps) {
  const {
    errors, canReadLogs, contextStatus, isDemoMode, lifecycleId, setErrorFilters,
    setErrorPage, setErrorPageSize, refreshErrors, openErrorDetail, closeErrorDetail,
  } = controller;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [message, setMessage] = useState<{ owner: typeof refreshErrors; text: string } | null>(null);
  const available = isDemoMode && contextStatus === "ready" && canReadLogs && lifecycleId !== null;
  const [draftState, setDraftState] = useState(() => ({
    owner: lifecycleId,
    values: available ? draftFromFilters(errors.filters) : emptyDraft,
  }));
  let draft = draftState.values;
  if (draftState.owner !== lifecycleId) {
    // Discard the previous lifecycle's draft before React commits this render.
    draft = available ? draftFromFilters(errors.filters) : emptyDraft;
    setDraftState({ owner: lifecycleId, values: draft });
  }
  const detail = available ? errors.detail.data : null;
  const currentMessage = message?.owner === refreshErrors ? message.text : null;
  const displayError = currentMessage ??
    (errors.error ? failureMessage(errors.error) : errors.detail.error ? failureMessage(errors.detail.error) : null);

  function changeDraft(field: keyof ErrorDraft, value: string): void {
    if (!available || lifecycleId === null) return;
    setDraftState((current) => current.owner === lifecycleId
      ? { ...current, values: { ...current.values, [field]: value } }
      : current);
  }

  function reportFailure(result: DemoServiceResult<unknown>): void {
    setMessage(result.status === "success" ? null : { owner: refreshErrors, text: failureMessage(result) });
  }

  function submitFilters(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!available || lifecycleId === null) return;
    const parsed = demoErrorLogQuerySchema.safeParse({
      page: 1,
      per_page: errors.filters.per_page,
      level: textValue(draft.level),
      error_code: textValue(draft.error_code),
      keyword: textValue(draft.keyword),
      from: textValue(draft.from),
      to: textValue(draft.to),
    });
    if (!parsed.success) {
      setMessage({ owner: refreshErrors, text: parsed.error.issues.map((issue) => issue.message).join(" ") });
      return;
    }
    reportFailure(setErrorFilters({
      level: parsed.data.level,
      error_code: parsed.data.error_code,
      keyword: parsed.data.keyword,
      from: parsed.data.from,
      to: parsed.data.to,
    }));
  }

  function resetFilters(): void {
    if (!available || lifecycleId === null) return;
    const result = setErrorFilters({
      level: undefined, error_code: undefined, keyword: undefined, from: undefined, to: undefined,
    });
    if (result.status === "success") {
      setDraftState((current) => current.owner === lifecycleId
        ? { ...current, values: emptyDraft }
        : current);
    }
    reportFailure(result);
  }

  const pagination = errors.data?.pagination;

  return (
    <section className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight">Nhật ký lỗi kỹ thuật</h2>
          <p className="mt-1 text-sm text-muted-foreground">Tra cứu lỗi hệ thống trong dữ liệu mô phỏng.</p>
        </div>
        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">DEMO — dữ liệu giả lập</Badge>
      </div>

      {!available ? (
        <div role="status" className="rounded-md border bg-muted/30 p-5 text-sm text-muted-foreground">
          {!isDemoMode ? "Chế độ dữ liệu thật chưa khả dụng." : contextStatus !== "ready" || lifecycleId === null ? "Phiên Demo chưa sẵn sàng." : "Bạn không có quyền xem nhật ký lỗi kỹ thuật."}
        </div>
      ) : (
        <>
          <form onSubmit={submitFilters} className="space-y-4 rounded-lg border bg-card p-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor={`${id}-level`} className="text-sm font-medium">Mức độ</label>
                <select id={`${id}-level`} name="level" value={draft.level} onChange={(event) => changeDraft("level", event.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <option value="">Tất cả</option>
                  <option value="warning">Warning</option>
                  <option value="error">Error</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${id}-code`} className="text-sm font-medium">Mã lỗi</label>
                <Input id={`${id}-code`} name="error_code" maxLength={100} value={draft.error_code} onChange={(event) => changeDraft("error_code", event.target.value)} placeholder="Mã lỗi Demo" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${id}-keyword`} className="text-sm font-medium">Từ khóa</label>
                <Input id={`${id}-keyword`} name="keyword" maxLength={200} value={draft.keyword} onChange={(event) => changeDraft("keyword", event.target.value)} placeholder="Tìm trong nội dung lỗi" />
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

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/30 p-3">
            <div className="text-sm text-muted-foreground">
              <p>Trạng thái xử lý không được cung cấp.</p>
              <p id={`${id}-resolution-reason`}>Chưa hỗ trợ cập nhật trạng thái xử lý lỗi.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled aria-describedby={`${id}-resolution-reason`}>Đánh dấu đã xử lý</Button>
              <Button type="button" variant="outline" size="sm" disabled aria-describedby={`${id}-resolution-reason`}>Mở lại</Button>
            </div>
          </div>

          {displayError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{displayError}</div>
          )}
          {errors.detail.loading && <div role="status" className="text-sm text-muted-foreground">Đang tải chi tiết Demo...</div>}
          {errors.loading ? (
            <div role="status" className="rounded-md border p-6 text-center text-sm text-muted-foreground">Đang tải nhật ký lỗi Demo...</div>
          ) : errors.error ? null : errors.empty ? (
            <div role="status" className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Không tìm thấy nhật ký lỗi phù hợp.</div>
          ) : errors.data ? (
            <Table className="min-w-[72rem]">
              <TableCaption className="sr-only">Danh sách nhật ký lỗi kỹ thuật Demo</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">ID</TableHead>
                  <TableHead scope="col">Thời gian</TableHead>
                  <TableHead scope="col">Mức độ</TableHead>
                  <TableHead scope="col">Mã lỗi</TableHead>
                  <TableHead scope="col">Nội dung lỗi</TableHead>
                  <TableHead scope="col">Metadata Demo</TableHead>
                  <TableHead scope="col">Trạng thái xử lý</TableHead>
                  <TableHead scope="col">Chi tiết</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {errors.data.items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>{row.id}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatTime(row.created_at)}</TableCell>
                    <TableCell><SeverityBadge level={row.level} /></TableCell>
                    <TableCell className="break-all font-mono text-xs">{row.error_code}</TableCell>
                    <TableCell className="max-w-sm break-all">{row.message}</TableCell>
                    <TableCell className="max-w-xs break-all text-xs">
                      <div>Phương thức: {row.method ?? "—"}</div>
                      <div>Đường dẫn: {row.path ?? "—"}</div>
                    </TableCell>
                    <TableCell>Không có dữ liệu</TableCell>
                    <TableCell>
                      <Button type="button" variant="outline" size="sm" aria-label={`Xem chi tiết lỗi ${row.id}`} onClick={(event) => {
                        triggerRef.current = event.currentTarget;
                        reportFailure(openErrorDetail(row.id));
                      }}>
                        <Eye aria-hidden="true" className="h-4 w-4" />Chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}

          {pagination && !errors.error && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>Tổng số: {pagination.total} bản ghi</span>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor={`${id}-page-size`}>Số dòng</label>
                <select id={`${id}-page-size`} value={errors.filters.per_page} onChange={(event) => reportFailure(setErrorPageSize(Number(event.target.value)))} className="h-9 rounded-md border border-input bg-background px-2">
                  {[5, 10, 20, 30, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
                <Button type="button" variant="outline" size="icon" aria-label="Trang trước" disabled={errors.loading || pagination.page <= 1} onClick={() => reportFailure(setErrorPage(pagination.page - 1))}><ChevronLeft aria-hidden="true" className="h-4 w-4" /></Button>
                <span aria-live="polite">Trang {pagination.total_pages === 0 ? 0 : pagination.page} / {pagination.total_pages}</span>
                <Button type="button" variant="outline" size="icon" aria-label="Trang tiếp theo" disabled={errors.loading || pagination.page >= pagination.total_pages} onClick={() => reportFailure(setErrorPage(pagination.page + 1))}><ChevronRight aria-hidden="true" className="h-4 w-4" /></Button>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog open={detail !== null} onOpenChange={(open) => {
        if (!open && available) reportFailure(closeErrorDetail());
      }}>
        <DialogContent className="max-w-3xl min-w-0" onCloseAutoFocus={(event) => {
          event.preventDefault();
          const trigger = triggerRef.current;
          if (trigger?.isConnected && !trigger.disabled) trigger.focus();
          else headingRef.current?.focus();
        }}>
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle>Chi tiết lỗi Demo #{detail.id}</DialogTitle>
                <DialogDescription>Thông tin lỗi và metadata giả lập, chỉ dùng để xem.</DialogDescription>
              </DialogHeader>
              <dl className="grid gap-3 rounded-md border bg-muted/20 p-4 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Thời gian</dt><dd>{formatTime(detail.created_at)}</dd></div>
                <div><dt className="text-muted-foreground">Mức độ</dt><dd><SeverityBadge level={detail.level} /></dd></div>
                <div><dt className="text-muted-foreground">Mã lỗi</dt><dd className="break-all font-mono">{detail.error_code}</dd></div>
                <div><dt className="text-muted-foreground">Trạng thái xử lý</dt><dd>Không có dữ liệu</dd></div>
                <div><dt className="text-muted-foreground">Phương thức Demo</dt><dd className="break-all">{detail.method ?? "—"}</dd></div>
                <div><dt className="text-muted-foreground">Đường dẫn Demo</dt><dd className="break-all">{detail.path ?? "—"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-muted-foreground">Nội dung lỗi</dt><dd className="whitespace-pre-wrap break-all">{detail.message}</dd></div>
              </dl>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
