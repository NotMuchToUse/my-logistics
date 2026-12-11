import { useEffect, useState } from "react";
import { FormProvider, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AdministrativeMergerBanner } from "@/shared/components/AdministrativeMergerBanner";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { ContactFields, DraftInput, DraftSelect } from "../components/DraftFields";
import { shipmentDraftSchema, type ShipmentDraft } from "../schemas/shipment-create.schema";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "../constants/shipment-create.constants";
import { summarizeParcels } from "../utils/shipment-create.utils";
import { getMockCargoCategory } from "../api/shipment-create.mock";
import {
  calculateLiveShipmentQuote,
  createShipment as submitShipment,
  fetchLivePricingCatalog,
  resolveFreightPaymentStatus,
  type LivePricingCatalog,
} from "../api/shipment-create.api";
import { useShipmentOptions } from "../hooks/useShipmentOptions";
import type { MockFreightPaymentStatus, MockShipmentCreateResult } from "../api/shipment-create.mock";
const emptyContact = { name: "", phone: "", provinceId: 0, districtId: 0, wardId: 0, addressDetail: "" };
const emptyParcel = () => ({ lengthCm: Number.NaN, widthCm: Number.NaN, heightCm: Number.NaN, actualWeightGram: Number.NaN });
const paymentStatusLabels: Record<MockFreightPaymentStatus, string> = {
  unpaid: "Chưa thu cước",
  paid_at_counter: "Đã thu tại quầy",
  collected_by_driver: "Tài xế thu",
  invoiced_postpaid: "Ghi nợ trả sau",
};
function formatCurrency(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}
function formatWeight(value: number) {
  return `${value.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} g`;
}
import { isAxiosError } from "axios";
interface BackendApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, string[]>;
  };
}
function extractSubmissionErrorMessage(error: unknown): string {
  if (isAxiosError<BackendApiErrorBody>(error)) {
    const apiError = error.response?.data?.error;
    if (apiError) {
      const fieldDetails = apiError.details
        ? Object.entries(apiError.details)
            .flatMap(([field, messages]) =>
              Array.isArray(messages) ? messages.map((msg) => `${field}: ${msg}`) : [],
            )
            .join(" | ")
        : "";
      return [apiError.message, fieldDetails].filter(Boolean).join(" — ") || "Không thể tạo vận đơn.";
    }
  }
  return error instanceof Error ? error.message : "Không thể tạo vận đơn. Vui lòng thử lại.";
}
export function ShipmentCreatePage() {
  const branchId = useBranchScopeStore((state) => state.activeBranchId);
  const roles = useAuthStore((state) => state.roles);
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const form = useForm<ShipmentDraft>({
    resolver: zodResolver(shipmentDraftSchema),
    defaultValues: {
      sender: { ...emptyContact },
      receiver: { ...emptyContact },
      parcels: [emptyParcel()],
      serviceTypeId: 0,
      cargoCategoryId: 0,
      selectedVasIds: [],
      codAmount: "0",
      declaredValue: "0",
      paymentMethod: "ngttn",
    },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "parcels" });
  useWatch({ control: form.control });
  const values = form.getValues();
  const summary = summarizeParcels(values.parcels ?? []);
  const serviceTypes = useShipmentOptions("service-types");
  const vas = useShipmentOptions("value-added-services");
  const [pricingCatalog, setPricingCatalog] = useState<LivePricingCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetchLivePricingCatalog(controller.signal)
      .then((data) => {
        setPricingCatalog(data);
        setCatalogError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setCatalogError(err instanceof Error ? err.message : "Không tải được bảng giá.");
      });
    return () => controller.abort();
  }, []);
  const { quote, reason: quoteReason } = calculateLiveShipmentQuote(values, pricingCatalog);
  const cargoCategory = getMockCargoCategory(values.cargoCategoryId);
  const selectedServiceName =
    serviceTypes.rows.find((row) => row.id === values.serviceTypeId)?.name ?? "Dịch vụ vận chuyển";
  const canCollectAtCounter =
    hasPermission("*") ||
    roles.some((role) =>
      ["receptionist", "branch_manager", "accountant", "system_admin", "system_dev"].includes(role),
    );
  const [counterCollected, setCounterCollected] = useState(false);
  const [previewSnapshot, setPreviewSnapshot] = useState<string | null>(null);
  const [createdRecord, setCreatedRecord] = useState<{ snapshot: string; result: MockShipmentCreateResult } | null>(null);
  const [submissionIssue, setSubmissionIssue] = useState<{ snapshot: string; message: string } | null>(null);
  const snapshot = JSON.stringify({ values, branchId });
  const previewIsCurrent = previewSnapshot === snapshot;
  const createdShipment = createdRecord?.snapshot === snapshot ? createdRecord.result : null;
  const submissionError = submissionIssue?.snapshot === snapshot ? submissionIssue.message : null;
  const dirty = form.formState.isDirty;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const canCreateShipment =
    hasPermission("*") ||
    hasPermission("shipments.create") ||
    hasPermission("shipment.create") ||
    roles.some((role) =>
      ["receptionist", "coordinator", "branch_manager", "accountant", "system_admin", "system_dev"].includes(role),
    );
  if (!canCreateShipment) {
    return (
      <section className="space-y-4">
        <h1 className="text-xl font-semibold sm:text-2xl">Tạo vận đơn</h1>
        <AdministrativeMergerBanner />
        <p role="status">Tài khoản hiện tại không có quyền tạo vận đơn.</p>
      </section>
    );
  }
  const previewShipment = async () => {
    const valid = await form.trigger();
    if (!valid) {
      setSubmissionIssue({ snapshot, message: "Vui lòng kiểm tra và điền đầy đủ các trường được đánh dấu." });
      return;
    }
    if (branchId === null) {
      setSubmissionIssue({ snapshot, message: "Vui lòng chọn chi nhánh/bưu cục cụ thể trên thanh Phạm vi." });
      return;
    }
    if (!quote) {
      setSubmissionIssue({ snapshot, message: quoteReason ?? "Chưa đủ thông tin để tính cước vận đơn." });
      return;
    }
    setSubmissionIssue(null);
    setPreviewSnapshot(snapshot);
  };
  const onCreateShipment = form.handleSubmit(async (draft) => {
    if (!previewIsCurrent || !quote) {
      setSubmissionIssue({ snapshot, message: "Vui lòng bấm Xem trước vận đơn sau khi thay đổi thông tin." });
      return;
    }
    setSubmissionIssue(null);
    try {
      const result = await submitShipment(draft, counterCollected);
      setCreatedRecord({ snapshot, result });
    } catch (error) {
      setSubmissionIssue({
        snapshot,
        message: extractSubmissionErrorMessage(error),
      });
    }
  });
  const resetForNewOrder = () => {
    form.reset({
      sender: { ...emptyContact },
      receiver: { ...emptyContact },
      parcels: [emptyParcel()],
      serviceTypeId: 0,
      cargoCategoryId: 0,
      selectedVasIds: [],
      codAmount: "0",
      declaredValue: "0",
      paymentMethod: "ngttn",
    });
    setCounterCollected(false);
    setPreviewSnapshot(null);
    setCreatedRecord(null);
    setSubmissionIssue(null);
  };
  return (
    <FormProvider {...form}>
      <form noValidate className="space-y-6 text-sm" onSubmit={onCreateShipment}>
        <header className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Tạo vận đơn</h1>
          <p className="text-muted-foreground">Nhập thông tin gửi nhận và chi tiết từng kiện hàng.</p>
        </header>
        <AdministrativeMergerBanner />
        {branchId === null && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive">
            Vui lòng chọn một chi nhánh hoặc bưu cục cụ thể trên thanh Phạm vi phía trên để tạo vận đơn.
          </p>
        )}
        {catalogError && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive">
            Lỗi tải dữ liệu bảng giá: {catalogError}
          </p>
        )}
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-6">
            <ContactFields side="sender" title="Người gửi" onPriceChange={() => setCounterCollected(false)} />
            <ContactFields side="receiver" title="Người nhận" onPriceChange={() => setCounterCollected(false)} />
            <section className="space-y-4 rounded-lg border p-4 sm:p-6">
              <h2 className="font-semibold">Kiện hàng</h2>
              {fields.map((field, index) => (
                <fieldset key={field.id} className="min-w-0 space-y-4 rounded-md border p-4">
                  <legend className="px-2 font-medium">Kiện {index + 1}</legend>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <DraftInput name={`parcels.${index}.lengthCm`} label="Dài (cm)" numeric onValueChange={() => setCounterCollected(false)} />
                    <DraftInput name={`parcels.${index}.widthCm`} label="Rộng (cm)" numeric onValueChange={() => setCounterCollected(false)} />
                    <DraftInput name={`parcels.${index}.heightCm`} label="Cao (cm)" numeric onValueChange={() => setCounterCollected(false)} />
                    <DraftInput name={`parcels.${index}.actualWeightGram`} label="Trọng lượng thực (gram)" numeric onValueChange={() => setCounterCollected(false)} />
                  </div>
                  <Button type="button" variant="outline" disabled={fields.length === 1} onClick={() => { remove(index); setCounterCollected(false); }} aria-label={`Xóa kiện ${index + 1}`}>
                    <Trash2 className="mr-2 h-4 w-4" />Xóa kiện
                  </Button>
                </fieldset>
              ))}
              <Button type="button" variant="outline" onClick={() => { append(emptyParcel()); setCounterCollected(false); }}>
                <Plus className="mr-2 h-4 w-4" />Thêm kiện hàng
              </Button>
            </section>
            <section className="space-y-4 rounded-lg border p-4 sm:p-6">
              <h2 className="font-semibold">Dịch vụ và hàng hóa</h2>
              <DraftSelect name="serviceTypeId" label="Dịch vụ chính" resource="service-types" onChange={() => setCounterCollected(false)} />
              <DraftSelect name="cargoCategoryId" label="Loại hàng hóa" resource="cargo-categories" />
              {cargoCategory?.requires_special_handling ? (
                <p role="status" className="rounded-md bg-muted p-3 text-xs">Loại hàng hóa này yêu cầu quy trình xử lý và đóng gói đặc biệt.</p>
              ) : null}
              <div className="space-y-2">
                <Label htmlFor="draft-vas">Dịch vụ gia tăng</Label>
                <Select
                  value=""
                  disabled={vas.loading || !!vas.error}
                  onValueChange={(id) => {
                    const ids = form.getValues("selectedVasIds");
                    if (!ids.includes(Number(id))) {
                      form.setValue("selectedVasIds", [...ids, Number(id)], { shouldDirty: true, shouldValidate: true });
                      setCounterCollected(false);
                    }
                  }}
                >
                  <SelectTrigger id="draft-vas"><SelectValue placeholder="Thêm dịch vụ gia tăng" /></SelectTrigger>
                  <SelectContent>
                    {vas.rows.filter((row) => !values.selectedVasIds.includes(row.id)).map((row) => (
                      <SelectItem key={row.id} value={String(row.id)}>{row.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {vas.error && <p role="alert">Không tải được DVGT. <Button type="button" variant="outline" onClick={vas.retry}>Thử lại</Button></p>}
                <ul className="space-y-2">
                  {values.selectedVasIds.map((id) => (
                    <li key={id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5">
                      <span>{vas.rows.find((row) => row.id === id)?.name ?? "Dịch vụ đã chọn"}</span>
                      <Button type="button" variant="ghost" size="sm" onClick={() => { form.setValue("selectedVasIds", form.getValues("selectedVasIds").filter((value) => value !== id), { shouldDirty: true, shouldValidate: true }); setCounterCollected(false); }}>Bỏ chọn</Button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <DraftInput name="codAmount" label="Tiền thu hộ COD (đ)" decimal />
                <DraftInput name="declaredValue" label="Giá trị khai báo (đ)" decimal onValueChange={() => setCounterCollected(false)} />
              </div>
            </section>
            <section className="space-y-4 rounded-lg border p-4 sm:p-6">
              <h2 className="font-semibold">Thanh toán</h2>
              <Label htmlFor="payment-method">Hình thức thanh toán cước</Label>
              <Select
                value={values.paymentMethod}
                onValueChange={(value) => {
                  const parsed = shipmentDraftSchema.shape.paymentMethod.safeParse(value);
                  if (parsed.success) {
                    form.setValue("paymentMethod", parsed.data, { shouldDirty: true, shouldValidate: true });
                    setCounterCollected(false);
                  }
                }}
              >
                <SelectTrigger id="payment-method"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((method) => (
                    <SelectItem key={method} value={method}>{PAYMENT_METHOD_LABELS[method]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {values.paymentMethod === "ngttn" && canCollectAtCounter ? (
                <label className="flex items-start gap-2 rounded-md border p-3">
                  <input
                    type="checkbox"
                    checked={counterCollected}
                    disabled={createdShipment !== null}
                    onChange={(event) => setCounterCollected(event.target.checked)}
                    aria-label="Xác nhận đã thu cước tại quầy"
                  />
                  <span>Xác nhận đã thu cước trực tiếp tại quầy</span>
                </label>
              ) : values.paymentMethod === "ngttn" ? (
                <p role="status" className="text-xs text-muted-foreground">
                  Lưu ý: Tài khoản điều phối không thu tiền mặt trực tiếp; khoản thu sẽ được xác nhận khi bàn giao hàng tại bưu cục.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Cước vận chuyển sẽ được đối soát theo hình thức thanh toán đã chọn.
                </p>
              )}
            </section>
          </div>
          <aside className="h-fit space-y-4 rounded-lg border p-4 sm:p-6" aria-live="polite">
            <h2 className="font-semibold">Tóm tắt và tạm tính cước</h2>
            <dl className="space-y-2">
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Số kiện</dt><dd className="tabular-nums">{summary.count}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Trọng lượng thực</dt><dd className="tabular-nums">{summary.actualWeightGram === null ? "Chưa hợp lệ" : formatWeight(summary.actualWeightGram)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Trọng lượng quy đổi</dt><dd className="tabular-nums">{quote ? formatWeight(quote.volumetricWeightGram) : "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Trọng lượng tính cước</dt><dd className="font-medium tabular-nums">{quote ? formatWeight(quote.chargeableWeightGram) : "—"}</dd></div>
              <div className="space-y-1 pt-1"><dt className="text-muted-foreground">Tuyến vận chuyển</dt><dd className="font-medium">{quote?.routeLabel ?? "Chưa xác định"}</dd></div>
            </dl>
            {quote ? (
              <dl className="space-y-2 border-t pt-3">
                <div className="flex justify-between gap-2"><dt>Cước chính</dt><dd className="tabular-nums">{formatCurrency(quote.baseFreight)}</dd></div>
                {quote.surcharges.map((row) => (
                  <div key={row.code} className="flex justify-between gap-2"><dt>{row.name}</dt><dd className="tabular-nums">{formatCurrency(row.amount)}</dd></div>
                ))}
                {quote.valueAddedServices.map((row) => (
                  <div key={row.code} className="flex justify-between gap-2"><dt>{row.name}</dt><dd className="tabular-nums">{formatCurrency(row.amount)}</dd></div>
                ))}
                <div className="flex justify-between gap-2"><dt>Thuế VAT (10%)</dt><dd className="tabular-nums">{formatCurrency(quote.vat)}</dd></div>
                <div className="flex justify-between gap-2 border-t pt-2 font-semibold">
                  <dt>Tổng cước vận chuyển</dt>
                  <dd className="tabular-nums text-primary">{formatCurrency(quote.totalFreight)}</dd>
                </div>
              </dl>
            ) : (
              <p role="status" className="rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
                {quoteReason ?? "Chọn tuyến, dịch vụ và nhập kiện hợp lệ để xem báo giá."}
              </p>
            )}
            <div className="flex justify-between gap-2 border-t pt-3">
              <p className="font-medium">COD (thu hộ)</p>
              <p className="font-medium tabular-nums">{formatCurrency(Number(values.codAmount) || 0)}</p>
            </div>
          </aside>
        </div>
        {previewIsCurrent && quote && (
          <section className="space-y-2 rounded-lg border bg-muted/20 p-4 sm:p-6" aria-labelledby="shipment-preview-title">
            <h2 id="shipment-preview-title" className="font-semibold">Xác nhận thông tin vận đơn</h2>
            <p><span className="text-muted-foreground">Hành trình:</span> {values.sender.name} ({values.sender.phone}) → {values.receiver.name} ({values.receiver.phone})</p>
            <p><span className="text-muted-foreground">Dịch vụ & Tuyến:</span> {selectedServiceName} · {cargoCategory?.name ?? "Hàng hóa thông thường"} · {quote.routeLabel}</p>
            <p><span className="text-muted-foreground">Quy cách:</span> {summary.count} kiện · Trọng lượng tính cước {formatWeight(quote.chargeableWeightGram)}</p>
            <p><span className="text-muted-foreground">Chi phí:</span> Tổng cước {formatCurrency(quote.totalFreight)} · Tiền thu hộ COD {formatCurrency(quote.codAmount)}</p>
            <p><span className="text-muted-foreground">Trạng thái cước:</span> {paymentStatusLabels[resolveFreightPaymentStatus(values.paymentMethod, counterCollected)]}</p>
          </section>
        )}
        {submissionError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive">{submissionError}</p>}
        {createdShipment && (
          <div role="status" className="flex flex-col justify-between gap-3 rounded-md border border-green-600 bg-green-50/70 p-4 text-green-950 sm:flex-row sm:items-center">
            <p>
              Tạo vận đơn thành công! Mã vận đơn: <strong>{createdShipment.mockPublicId}</strong> · Trạng thái cước: {paymentStatusLabels[createdShipment.freightPaymentStatus]}.
            </p>
            <Button type="button" variant="outline" size="sm" onClick={resetForNewOrder}>
              Tạo vận đơn mới
            </Button>
          </div>
        )}
        <footer className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => void previewShipment()}>Xem trước vận đơn</Button>
          <Button type="submit" disabled={!previewIsCurrent || !quote || branchId === null || form.formState.isSubmitting || createdShipment !== null}>
            {form.formState.isSubmitting ? "Đang tạo vận đơn…" : createdShipment ? "Đã tạo vận đơn" : "Tạo vận đơn"}
          </Button>
        </footer>
      </form>
    </FormProvider>
  );
}