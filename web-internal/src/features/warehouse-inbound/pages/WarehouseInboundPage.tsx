import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, FileCheck2, LoaderCircle, PackageCheck, ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { formatDateTime } from "@/core/utils/formatters";
import { WAREHOUSE_INBOUND_OPTIONS } from "../constants/warehouse-inbound.constants";
import {
  confirmInboundReceipt,
  createInboundReceipt,
  findOpenInboundReceipt,
  scanInboundReceipt,
  type WarehouseInboundReceipt,
} from "../api/warehouse-inbound.api";
import type { WarehouseInboundType } from "../types/warehouse-inbound.types";

const SHIPMENT_STATUS_LABELS: Record<string, string> = {
  in_warehouse: "Đã nhập kho",
  bagged: "Đã đóng túi",
  in_transit: "Đang trung chuyển",
  out_for_delivery: "Đang giao hàng",
  pending_return: "Chờ chuyển hoàn",
};

function getErrorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "error" in error) {
    const apiError = error.error;
    if (
      typeof apiError === "object" &&
      apiError !== null &&
      "message" in apiError &&
      typeof apiError.message === "string"
    ) return apiError.message;
  }
  return error instanceof Error ? error.message : "Không thể hoàn tất yêu cầu.";
}

export function WarehouseInboundPage() {
  const warehouseId = useBranchScopeStore((state) => state.activeWarehouseId);
  const [receipt, setReceipt] = useState<WarehouseInboundReceipt | null>(null);
  const [inboundType, setInboundType] = useState<WarehouseInboundType>("linehaul_in");
  const [barcode, setBarcode] = useState("");
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const items = receipt?.items ?? [];

  useEffect(() => {
    let active = true;
    setReceipt(null);
    setErrorMessage(null);
    if (warehouseId === null) return () => { active = false; };

    setLoading(true);
    void findOpenInboundReceipt(warehouseId)
      .then((draft) => {
        if (active) setReceipt(draft);
      })
      .catch((error: unknown) => {
        if (active) setErrorMessage(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [warehouseId]);

  const scan = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const tracking_code = barcode.trim().toUpperCase();
    if (!warehouseId || !tracking_code || scanning) return;

    setScanning(true);
    setErrorMessage(null);
    try {
      const item = { tracking_code, inbound_source_type: inboundType };
      const updated = receipt
        ? await scanInboundReceipt(receipt.public_id, item)
        : await createInboundReceipt(warehouseId, item);
      setReceipt(updated);
      setBarcode("");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setScanning(false);
    }
  }, [barcode, inboundType, receipt, scanning, warehouseId]);

  const confirm = useCallback(async () => {
    if (!receipt || items.length === 0 || confirming) return;
    setConfirming(true);
    setErrorMessage(null);
    try {
      setReceipt(await confirmInboundReceipt(receipt.public_id, receipt.version));
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setConfirming(false);
    }
  }, [confirming, items.length, receipt]);

  const canScan = warehouseId !== null && receipt?.status !== "confirmed";

  return (
    <section className="min-w-0 space-y-6">
      <header className="space-y-2">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Nhập kho Barcode</h1>
        <p className="text-sm text-muted-foreground">
          Quét mã vận đơn vào phiếu nhập kho đang mở và xác nhận để cập nhật tồn kho.
        </p>
      </header>

      {warehouseId === null ? (
        <p role="alert" className="rounded-md border border-destructive/40 p-4 text-sm text-destructive">
          Chọn kho làm việc trước khi nhập hàng.
        </p>
      ) : null}
      {errorMessage ? (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ScanBarcode className="h-5 w-5" aria-hidden="true" />
            Quét hàng vào phiếu nhập
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="inbound-source">Nguồn nhập kho</Label>
            <Select
              value={inboundType}
              onValueChange={(value) => setInboundType(value as WarehouseInboundType)}
              disabled={!canScan || scanning || loading}
            >
              <SelectTrigger id="inbound-source">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WAREHOUSE_INBOUND_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <form onSubmit={(event) => void scan(event)} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-2">
              <Label htmlFor="inbound-tracking-code">Mã vận đơn</Label>
              <Input
                id="inbound-tracking-code"
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                autoComplete="off"
                disabled={!canScan || scanning || loading}
                placeholder="Nhập hoặc quét mã vận đơn"
              />
            </div>
            <Button type="submit" disabled={!canScan || scanning || loading || !barcode.trim()}>
              {scanning ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <PackageCheck className="mr-2 h-4 w-4" />}
              Ghi nhận mã
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {receipt ? `Phiếu ${receipt.receipt_code}` : "Phiếu nhập kho"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Đang tải phiếu nhập kho.
            </div>
          ) : !receipt || items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có vận đơn trong phiếu nhập đang mở.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead><tr className="border-b text-muted-foreground">
                  <th className="p-3">Mã vận đơn</th><th className="p-3">Nguồn nhập</th>
                  <th className="p-3">Trạng thái</th><th className="p-3">Thời điểm quét</th>
                </tr></thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-b last:border-0">
                      <td className="p-3 font-mono">
                        <div className="flex items-center gap-2">
                          <span>{item.tracking_code}</span>
                          {Boolean(item.is_wrong_route) ? (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-sans text-amber-800">
                              <AlertTriangle className="h-3 w-3" /> Sai tuyến
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="p-3">{WAREHOUSE_INBOUND_OPTIONS.find((option) => option.value === item.inbound_source_type)?.label ?? item.inbound_source_type}</td>
                      <td className="p-3">{SHIPMENT_STATUS_LABELS[item.status] ?? item.status}</td>
                      <td className="p-3">{formatDateTime(item.scanned_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Button
            type="button"
            disabled={!receipt || items.length === 0 || receipt.status === "confirmed" || confirming || scanning}
            onClick={() => void confirm()}
          >
            {confirming ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <FileCheck2 className="mr-2 h-4 w-4" />}
            Xác nhận nhập kho
          </Button>
          {receipt?.status === "confirmed" ? (
            <p role="status" className="text-sm text-emerald-700">
              Phiếu đã xác nhận lúc {receipt.confirmed_at ? formatDateTime(receipt.confirmed_at) : "—"}.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}