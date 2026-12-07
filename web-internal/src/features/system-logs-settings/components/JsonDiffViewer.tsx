import { useMemo, useState } from "react";
import { Equal, LockKeyhole, Minus, Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  DemoDiffPath,
  DemoDiffSide,
  DemoJsonDiffEntry,
  DemoSanitizedJson,
} from "../types/system-logs-settings.types.ts";
import { diffSanitizedDemoJson } from "../utils/redaction.ts";

export interface JsonDiffViewerProps {
  oldValues?: DemoSanitizedJson;
  newValues?: DemoSanitizedJson;
}

const statusPresentation = {
  added: { label: "Đã thêm", className: "border-emerald-200 bg-emerald-50 text-emerald-700", Icon: Plus },
  removed: { label: "Đã xóa", className: "border-red-200 bg-red-50 text-red-700", Icon: Minus },
  modified: { label: "Đã thay đổi", className: "border-amber-200 bg-amber-50 text-amber-800", Icon: Pencil },
  unchanged: { label: "Không thay đổi", className: "border-slate-200 bg-slate-50 text-slate-700", Icon: Equal },
  redacted: { label: "Đã ẩn", className: "border-slate-300 bg-slate-100 text-slate-700", Icon: LockKeyhole },
} satisfies Record<DemoJsonDiffEntry["status"], { label: string; className: string; Icon: typeof Plus }>;

function formatPath(path: DemoDiffPath): string {
  return `$${path.map((segment) => typeof segment === "number" ? `[${segment}]` : `[${JSON.stringify(segment)}]`).join("")}`;
}

function formatValue(value: DemoSanitizedJson): string {
  switch (value.kind) {
    case "redacted":
      return "Đã ẩn";
    case "scalar":
      return JSON.stringify(value.value);
    case "array":
      return `[${value.items.map(formatValue).join(", ")}]`;
    case "object":
      return `{${Object.entries(value.entries).map(([key, item]) => `${JSON.stringify(key)}: ${formatValue(item)}`).join(", ")}}`;
  }
}

function DiffValue({ side }: { side: DemoDiffSide }) {
  if (side.state === "missing") {
    return <span className="text-muted-foreground">Không tồn tại</span>;
  }
  return <code className="whitespace-pre-wrap break-all">{formatValue(side.value)}</code>;
}

export function JsonDiffViewer({ oldValues, newValues }: JsonDiffViewerProps) {
  const [hideUnchanged, setHideUnchanged] = useState(false);
  const entries = useMemo(
    () => oldValues === undefined || newValues === undefined
      ? []
      : diffSanitizedDemoJson(oldValues, newValues),
    [oldValues, newValues],
  );
  const visibleEntries = hideUnchanged
    ? entries.filter((entry) => entry.status !== "unchanged")
    : entries;
  const changeCount = entries.filter((entry) =>
    entry.status === "added" || entry.status === "removed" || entry.status === "modified",
  ).length;
  const redactedCount = entries.filter((entry) => entry.status === "redacted").length;

  return (
    <section aria-label="So sánh dữ liệu Demo" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          {entries.length > 0 && (
            <>
              <span>Thay đổi xác định: <strong className="text-foreground">{changeCount}</strong></span>
              {redactedCount > 0 && <span> · Mục đã ẩn: {redactedCount} (không tính vào thay đổi)</span>}
            </>
          )}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={hideUnchanged}
            onChange={(event) => setHideUnchanged(event.target.checked)}
            className="h-4 w-4 rounded border-input accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          Ẩn trường không thay đổi
        </label>
      </div>
      {visibleEntries.length === 0 ? (
        <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground" role="status">
          {entries.length === 0 ? "Không có dữ liệu so sánh." : "Không có trường nào để hiển thị."}
        </div>
      ) : (
        <Table className="min-w-[48rem] table-fixed">
          <TableCaption className="sr-only">So sánh giá trị Demo trước và sau thay đổi</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="w-1/4">Trường</TableHead>
              <TableHead scope="col" className="w-40">Trạng thái</TableHead>
              <TableHead scope="col">Trước</TableHead>
              <TableHead scope="col">Sau</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleEntries.map((entry) => {
              const { label, className, Icon } = statusPresentation[entry.status];
              return (
                <TableRow key={JSON.stringify(entry.path)}>
                  <TableCell className="break-all font-mono text-xs">{formatPath(entry.path)}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={className}>
                      <Icon aria-hidden="true" className="mr-1 h-3 w-3" />
                      {label}
                    </Badge>
                  </TableCell>
                  {entry.status === "redacted" ? (
                    <>
                      <TableCell className="text-muted-foreground">Đã ẩn</TableCell>
                      <TableCell className="text-muted-foreground">Đã ẩn</TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell><DiffValue side={entry.before} /></TableCell>
                      <TableCell><DiffValue side={entry.after} /></TableCell>
                    </>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
