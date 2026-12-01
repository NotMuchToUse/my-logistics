import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Pencil, RotateCcw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { demoSettingUpdateSchema, demoSettingsQuerySchema } from "../schemas/system-logs-settings.schema.ts";
import type { DemoServiceResult, DemoSetting } from "../types/system-logs-settings.types.ts";

type SettingsController = Pick<
  ReturnType<typeof useSystemLogsSettings>,
  | "isDemoMode"
  | "contextStatus"
  | "canReadSettings"
  | "canUpdateSettings"
  | "settings"
  | "setSettingsFilters"
  | "refreshSettings"
  | "updateSetting"
>;

export interface SystemSettingsTabProps {
  controller: SettingsController;
}

type Failure = Exclude<DemoServiceResult<never>, { status: "success" }>;

const typeLabels: Record<DemoSetting["value_type"], string> = {
  string: "Chuỗi",
  number: "Số",
  boolean: "Boolean",
};

function failureMessage(failure: Failure): string {
  if (failure.status === "forbidden") return "Bạn không có quyền thực hiện thao tác này.";
  if (failure.status === "validation") {
    return Object.values(failure.errors).flat().join(" ") || "Dữ liệu yêu cầu không hợp lệ.";
  }
  return failure.reason === "real-mode"
    ? "Chế độ dữ liệu thật chưa khả dụng."
    : "Phiên Demo không còn khả dụng. Vui lòng thử lại.";
}

function formatTime(value: string | null): string {
  if (value === null) return "Chưa cập nhật";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Không rõ"
    : `${new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "medium",
        timeZone: "UTC",
      }).format(date)} UTC`;
}

function displayValue(setting: DemoSetting): string {
  if (setting.value_type === "boolean") return setting.value ? "Bật" : "Tắt";
  return setting.value === "" ? '""' : String(setting.value);
}

function textValue(value: FormDataEntryValue | null): string | undefined {
  const text = typeof value === "string" ? value.trim() : "";
  return text || undefined;
}

export function SystemSettingsTab({ controller }: SystemSettingsTabProps) {
  const {
    settings, canReadSettings, canUpdateSettings, contextStatus, isDemoMode,
    setSettingsFilters, refreshSettings, updateSetting,
  } = controller;
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const ownerRef = useRef<typeof refreshSettings | null>(null);
  const pendingRef = useRef<symbol | null>(null);
  const id = useId();
  const [editing, setEditing] = useState<{ owner: typeof refreshSettings; setting: DemoSetting } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ owner: typeof refreshSettings; text: string; kind: "error" | "success" } | null>(null);
  const available = isDemoMode && contextStatus === "ready" && canReadSettings;
  const selected = available && canUpdateSettings && editing?.owner === refreshSettings && editing.setting.editable
    ? editing.setting
    : null;
  const currentMessage = message?.owner === refreshSettings ? message : null;

  useLayoutEffect(() => {
    ownerRef.current = refreshSettings;
    pendingRef.current = null;
    formRef.current?.reset();
    return () => {
      ownerRef.current = null;
      pendingRef.current = null;
    };
  }, [refreshSettings]);

  function reportFailure(result: DemoServiceResult<unknown>): void {
    setMessage(result.status === "success" ? null : { owner: refreshSettings, kind: "error", text: failureMessage(result) });
  }

  function submitFilters(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = demoSettingsQuerySchema.safeParse({
      group: textValue(form.get("group")),
      key: textValue(form.get("key")),
    });
    if (!parsed.success) {
      setMessage({ owner: refreshSettings, kind: "error", text: parsed.error.issues.map((issue) => issue.message).join(" ") });
      return;
    }
    reportFailure(setSettingsFilters(parsed.data));
  }

  function resetFilters(): void {
    reportFailure(setSettingsFilters({ group: undefined, key: undefined }));
  }

  async function submitUpdate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selected || pendingRef.current !== null) return;
    const raw = new FormData(event.currentTarget).get("value");
    if (typeof raw !== "string") {
      setEditError("Giá trị không hợp lệ.");
      return;
    }

    let value: string | number | boolean;
    if (selected.value_type === "number") {
      if (raw.trim() === "") {
        setEditError("Vui lòng nhập giá trị số.");
        return;
      }
      value = Number(raw);
    } else if (selected.value_type === "boolean") {
      if (raw !== "true" && raw !== "false") {
        setEditError("Giá trị boolean không hợp lệ.");
        return;
      }
      value = raw === "true";
    } else {
      value = raw;
    }

    const parsed = demoSettingUpdateSchema.safeParse({ key: selected.key, value });
    if (!parsed.success) {
      setEditError(parsed.error.issues.map((issue) => issue.message).join(" "));
      return;
    }
    const owner = refreshSettings;
    const submission = Symbol();
    pendingRef.current = submission;
    setEditError(null);
    try {
      const result = await updateSetting(parsed.data);
      if (ownerRef.current !== owner || pendingRef.current !== submission) return;
      if (result.status !== "success") {
        setEditError(failureMessage(result));
        return;
      }
      setEditing(null);
      setMessage({ owner, kind: "success", text: "Đã cập nhật dữ liệu Demo trong bộ nhớ." });
    } catch {
      if (ownerRef.current === owner && pendingRef.current === submission) {
        setEditError("Không thể cập nhật cấu hình Demo. Vui lòng thử lại.");
      }
    } finally {
      if (pendingRef.current === submission) pendingRef.current = null;
    }
  }

  return (
    <section className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight">Cấu hình tham số hệ thống</h2>
          <p className="mt-1 text-sm text-muted-foreground">Quản lý các tham số trong dữ liệu mô phỏng.</p>
        </div>
        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">DEMO — thay đổi chỉ lưu trong bộ nhớ</Badge>
      </div>

      {!available ? (
        <div role="status" className="rounded-md border bg-muted/30 p-5 text-sm text-muted-foreground">
          {!isDemoMode ? "Chế độ dữ liệu thật chưa khả dụng." : contextStatus !== "ready" ? "Phiên Demo chưa sẵn sàng." : "Bạn không có quyền xem cấu hình hệ thống."}
        </div>
      ) : (
        <>
          <form ref={formRef} onSubmit={submitFilters} className="space-y-4 rounded-lg border bg-card p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor={`${id}-group`} className="text-sm font-medium">Nhóm cấu hình</label>
                <Input id={`${id}-group`} name="group" maxLength={100} defaultValue={settings.filters.group ?? ""} placeholder="Nhóm Demo" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${id}-key`} className="text-sm font-medium">Key (khớp chính xác)</label>
                <Input id={`${id}-key`} name="key" maxLength={100} defaultValue={settings.filters.key ?? ""} placeholder="Key cấu hình Demo" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit"><Search aria-hidden="true" className="h-4 w-4" />Tìm kiếm</Button>
              <Button type="button" variant="outline" onClick={resetFilters}><RotateCcw aria-hidden="true" className="h-4 w-4" />Đặt lại bộ lọc</Button>
            </div>
          </form>

          {!canUpdateSettings && <p className="text-sm text-muted-foreground">Bạn chỉ có quyền xem cấu hình Demo.</p>}
          {currentMessage && (
            <div role={currentMessage.kind === "error" ? "alert" : "status"} className={currentMessage.kind === "error"
              ? "rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              : "rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"}>
              {currentMessage.text}
            </div>
          )}
          {settings.error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{failureMessage(settings.error)}</div>}
          {settings.loading ? (
            <div role="status" className="rounded-md border p-6 text-center text-sm text-muted-foreground">Đang tải cấu hình Demo...</div>
          ) : settings.error ? null : settings.empty ? (
            <div role="status" className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Không tìm thấy cấu hình phù hợp.</div>
          ) : settings.data ? (
            <Table className="min-w-[75rem]">
              <TableCaption className="sr-only">Danh sách cấu hình tham số Demo</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Key</TableHead>
                  <TableHead scope="col">Nhóm</TableHead>
                  <TableHead scope="col">Giá trị hiện tại</TableHead>
                  <TableHead scope="col">Kiểu dữ liệu</TableHead>
                  <TableHead scope="col">Mô tả</TableHead>
                  <TableHead scope="col">Cập nhật</TableHead>
                  <TableHead scope="col">Trạng thái</TableHead>
                  <TableHead scope="col">Chỉnh sửa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {settings.data.map((setting) => (
                  <TableRow key={setting.id}>
                    <TableCell className="break-all font-mono text-xs">{setting.key}</TableCell>
                    <TableCell className="break-all">{setting.group}</TableCell>
                    <TableCell className="max-w-sm whitespace-pre-wrap break-all">{displayValue(setting)}</TableCell>
                    <TableCell>{typeLabels[setting.value_type]}</TableCell>
                    <TableCell className="max-w-xs break-all">{setting.description ?? "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatTime(setting.updated_at)}</TableCell>
                    <TableCell><Badge variant="outline">{setting.editable ? "Có thể chỉnh sửa" : "Chỉ đọc"}</Badge></TableCell>
                    <TableCell>
                      <Button type="button" variant="outline" size="sm" disabled={!canUpdateSettings || !setting.editable} aria-label={`Chỉnh sửa ${setting.key}`} onClick={(event) => {
                        triggerRef.current = event.currentTarget;
                        setEditError(null);
                        setMessage(null);
                        setEditing({ owner: refreshSettings, setting });
                      }}>
                        <Pencil aria-hidden="true" className="h-4 w-4" />Chỉnh sửa
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </>
      )}

      <Dialog open={selected !== null} onOpenChange={(open) => {
        if (!open && pendingRef.current === null) setEditing(null);
      }}>
        <DialogContent className="max-w-2xl min-w-0" showCloseButton={!settings.submitting} onCloseAutoFocus={(event) => {
          event.preventDefault();
          const trigger = triggerRef.current;
          if (trigger?.isConnected && !trigger.disabled) trigger.focus();
          else headingRef.current?.focus();
        }}>
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>Chỉnh sửa cấu hình Demo</DialogTitle>
                <DialogDescription>Thay đổi chỉ áp dụng cho dữ liệu Demo trong bộ nhớ, không lưu Backend.</DialogDescription>
              </DialogHeader>
              <dl className="grid gap-3 rounded-md border bg-muted/20 p-4 text-sm sm:grid-cols-2">
                <div className="sm:col-span-2"><dt className="text-muted-foreground">Key</dt><dd className="break-all font-mono">{selected.key}</dd></div>
                <div><dt className="text-muted-foreground">Kiểu dữ liệu</dt><dd>{typeLabels[selected.value_type]}</dd></div>
                <div><dt className="text-muted-foreground">Giá trị hiện tại</dt><dd className="whitespace-pre-wrap break-all">{displayValue(selected)}</dd></div>
                <div className="sm:col-span-2"><dt className="text-muted-foreground">Mô tả</dt><dd className="break-all">{selected.description ?? "—"}</dd></div>
              </dl>
              <form onSubmit={submitUpdate} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor={`${id}-value`} className="text-sm font-medium">Giá trị mới</label>
                  {selected.value_type === "boolean" ? (
                    <select id={`${id}-value`} name="value" defaultValue={String(selected.value)} disabled={settings.submitting} aria-invalid={Boolean(editError)} aria-describedby={editError ? `${id}-edit-error` : undefined} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <option value="true">Bật</option>
                      <option value="false">Tắt</option>
                    </select>
                  ) : (
                    <Input id={`${id}-value`} name="value" type={selected.value_type === "number" ? "number" : "text"} step={selected.value_type === "number" ? "any" : undefined} defaultValue={String(selected.value)} disabled={settings.submitting} aria-invalid={Boolean(editError)} aria-describedby={editError ? `${id}-edit-error` : undefined} />
                  )}
                  {editError && <p id={`${id}-edit-error`} role="alert" className="text-sm text-red-700">{editError}</p>}
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" disabled={settings.submitting} onClick={() => {
                    if (pendingRef.current === null) setEditing(null);
                  }}>Hủy</Button>
                  <Button type="submit" disabled={settings.submitting}>{settings.submitting ? "Đang lưu Demo..." : "Lưu thay đổi Demo"}</Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
