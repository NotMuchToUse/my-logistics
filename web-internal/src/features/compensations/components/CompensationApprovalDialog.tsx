import { zodResolver } from "@hookform/resolvers/zod";
import { Ban, ShieldCheck } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  type DialogContentProps,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatVndCurrency } from "@/core/utils/formatters";
import type { DemoCompensationResult } from "../api/compensations.mock";
import { createDemoCompensationApprovalSchema } from "../schemas/compensations.schema";
import type {
  DemoBranchScope,
  DemoCompensation,
  DemoCompensationApproval,
  DemoResponsibleStaff,
} from "../types/compensations.types";
export interface CompensationApprovalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: DemoCompensation | null;
  staff: readonly DemoResponsibleStaff[];
  scope: DemoBranchScope | null;
  sessionKey: string;
  incidentCode?: string;
  shipmentCode?: string;
  branchNames?: Record<number, string>;
  disabled?: boolean;
  onCloseAutoFocus?: DialogContentProps["onCloseAutoFocus"];
  onApprove: (
    id: string,
    input: DemoCompensationApproval,
  ) => DemoCompensationResult<DemoCompensation> | Promise<DemoCompensationResult<DemoCompensation>>;
  onReject?: (
    id: string,
    rejectReason: string,
  ) => DemoCompensationResult<DemoCompensation> | Promise<DemoCompensationResult<DemoCompensation>>;
}
function parseInteger(value: string): number | null {
  if (!/^[0-9]+$/.test(value)) return null;
  const amount = Number(value);
  return Number.isSafeInteger(amount) ? amount : null;
}
const formSchema = z.object({
  approved_amount: z.string().refine((value) => {
    const amount = parseInteger(value);
    return amount !== null && amount > 0;
  }, "Nhập số tiền VND nguyên dương trong giới hạn an toàn."),
  compensation_method: z
    .enum(["", "bank_transfer", "cash_voucher", "invoice_offset"], {
      error: "Hình thức đền bù không hợp lệ.",
    })
    .refine((value) => value !== "", "Vui lòng chọn hình thức đền bù."),
  allocation_method: z
    .enum(["", "company_100", "staff_100", "shared"], {
      error: "Hình thức phân bổ không hợp lệ.",
    })
    .refine((value) => value !== "", "Vui lòng chọn hình thức phân bổ."),
  shared_company_amount: z.string(),
  responsible_user_id: z.string(),
});
type ApprovalForm = z.input<typeof formSchema>;
type ValidatedApprovalForm = z.output<typeof formSchema>;
const emptyForm: ApprovalForm = {
  approved_amount: "",
  compensation_method: "",
  allocation_method: "",
  shared_company_amount: "",
  responsible_user_id: "",
};
const selectClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const statusLabels = {
  proposed: "Chờ phê duyệt",
  approved: "Đã phê duyệt",
  paid: "Đã chi trả",
  rejected: "Đã từ chối",
};
function allocationAmounts(method: string, totalText: string, companyText: string) {
  const total = parseInteger(totalText);
  if (total === null || total <= 0) return { company: null, staff: null };
  if (method === "company_100") return { company: total, staff: 0 };
  if (method === "staff_100") return { company: 0, staff: total };
  if (method === "shared") {
    const company = parseInteger(companyText);
    if (company === null) return { company: null, staff: null };
    return { company, staff: company <= total ? total - company : null };
  }
  return { company: null, staff: null };
}
export function CompensationApprovalDialog(props: CompensationApprovalDialogProps) {
  const scope = props.scope;
  const key = JSON.stringify([
    props.open,
    props.sessionKey,
    scope?.scope_type,
    scope?.branch_id,
    scope?.warehouse_id,
    props.record,
  ]);
  return <ApprovalDialogSession key={key} {...props} />;
}
function ApprovalDialogSession({
  open,
  onOpenChange,
  record,
  staff,
  scope,
  incidentCode,
  shipmentCode,
  branchNames,
  disabled = false,
  onCloseAutoFocus,
  onApprove,
  onReject,
}: CompensationApprovalDialogProps) {
  const form = useForm<ApprovalForm, unknown, ValidatedApprovalForm>({
    resolver: zodResolver(formSchema),
    defaultValues: emptyForm,
  });
  const { getValues, reset, setError, setValue } = form;
  const amountText = useWatch({ control: form.control, name: "approved_amount" });
  const method = useWatch({ control: form.control, name: "allocation_method" });
  const companyText = useWatch({ control: form.control, name: "shared_company_amount" });
  const staffId = useWatch({ control: form.control, name: "responsible_user_id" });
  const [serviceError, setServiceError] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const mounted = useRef(false);
  const generation = useRef(0);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current += 1;
    };
  }, []);
  useLayoutEffect(() => {
    if (disabled) generation.current += 1;
  }, [disabled]);
  const isGlobalScope = !!scope && (scope.scope_type === "hq_all" || scope.scope_type === "region_center");
  const sameScope = !!record && !!scope && (
    isGlobalScope ||
    ((scope.scope_type === "branch" || scope.scope_type === "post_office") &&
      scope.branch_id !== null &&
      record.scope.branch_id === scope.branch_id)
  );
  const visibleRecord = sameScope ? record : null;
  const hasInvalidZeroClaim = !!visibleRecord && visibleRecord.claimed_amount <= 0;
  const canReview = visibleRecord?.status === "proposed" && !hasInvalidZeroClaim;
  const eligibleStaff = sameScope
    ? isGlobalScope
      ? staff
      : staff.filter((person) => !person.branch_id || person.branch_id === String(scope?.branch_id))
    : [];
  const amounts = allocationAmounts(method, amountText, companyText);
  const approvedAmount = parseInteger(amountText);
  const invalidStaff = amounts.staff !== null && amounts.staff > 0 &&
    !!staffId && !eligibleStaff.some((person) => person.id === staffId);
  const locked = disabled || submitting || !canReview;
  const excess = method === "shared" && amounts.company !== null &&
    approvedAmount !== null && amounts.company > approvedAmount
      ? amounts.company - approvedAmount
      : null;
  const total = amounts.company !== null && amounts.staff !== null
    ? amounts.company + amounts.staff
    : null;
  function clearStaffWhenZero(nextMethod: string, nextAmount: string, nextCompany: string) {
    if (nextMethod === "company_100" || allocationAmounts(nextMethod, nextAmount, nextCompany).staff === 0) {
      setValue("responsible_user_id", "", { shouldValidate: true });
    }
  }
  function setApprovalIssue(field: string, message: string) {
    if (field === "approved_amount" || field === "compensation_method" ||
        field === "allocation_method" || field === "responsible_user_id") {
      setError(field, { message });
    } else if (field === "company_liability_amount" || field === "staff_liability_amount") {
      setError("shared_company_amount", { message });
    } else {
      setServiceError(message);
    }
  }
  async function submit(data: ValidatedApprovalForm, startGeneration: number) {
    if (!mounted.current || startGeneration !== generation.current ||
        submittingRef.current || disabled || !open || !visibleRecord ||
        visibleRecord.status !== "proposed" || hasInvalidZeroClaim) return;
    const calculated = allocationAmounts(data.allocation_method, data.approved_amount, data.shared_company_amount);
    if (calculated.company === null || calculated.staff === null) {
      setError("shared_company_amount", {
        message: "Nhập phần công ty là số nguyên không âm, không vượt số tiền duyệt.",
      });
      return;
    }
    if (calculated.staff > 0 && data.responsible_user_id &&
        !eligibleStaff.some((person) => person.id === data.responsible_user_id)) {
      setError("responsible_user_id", { message: "Nhân viên không còn khả dụng trong phạm vi hiện tại." });
      return;
    }
    const parsed = createDemoCompensationApprovalSchema(visibleRecord).safeParse({
      approved_amount: parseInteger(data.approved_amount),
      compensation_method: data.compensation_method,
      allocation_method: data.allocation_method,
      company_liability_amount: calculated.company,
      staff_liability_amount: calculated.staff,
      responsible_user_id: data.responsible_user_id || null,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        setApprovalIssue(String(issue.path[0] ?? ""), issue.message);
      }
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setServiceError("");
    const submittedGeneration = generation.current;
    const stillCurrent = () => mounted.current && generation.current === submittedGeneration;
    try {
      const result = await onApprove(visibleRecord.id, parsed.data);
      if (!stillCurrent()) return;
      if (!result.ok) {
        setServiceError(result.message);
        for (const issue of result.issues ?? []) setApprovalIssue(issue.field.split(".")[0], issue.message);
        return;
      }
      reset(emptyForm);
      onOpenChange(false);
    } catch {
      if (stillCurrent()) setServiceError("Không thể phê duyệt đề xuất đền bù. Vui lòng thử lại.");
    } finally {
      submittingRef.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }
  async function handleRejectSubmit() {
    if (!visibleRecord || !onReject || submittingRef.current || disabled) return;
    if (rejectReason.trim().length < 3) {
      setServiceError("Vui lòng nhập lý do từ chối tối thiểu 3 ký tự.");
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setServiceError("");
    try {
      const result = await onReject(visibleRecord.id, rejectReason.trim());
      if (!mounted.current) return;
      if (!result.ok) {
        setServiceError(result.message);
        return;
      }
      setRejectReason("");
      setRejectOpen(false);
      onOpenChange(false);
    } finally {
      submittingRef.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }
  const recordBranchId = visibleRecord?.scope.branch_id ?? null;
  const recordBranchLabel = recordBranchId !== null
    ? (branchNames?.[recordBranchId] ?? `Chi nhánh #${recordBranchId}`)
    : "Toàn hệ thống";
  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!submittingRef.current) onOpenChange(next);
    }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto" showCloseButton={!submitting} onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Phê duyệt đề xuất đền bù</DialogTitle>
          <DialogDescription>Kiểm tra đề xuất và phân bổ chi phí đền bù theo chuẩn đối soát.</DialogDescription>
        </DialogHeader>
        {!visibleRecord ? (
          <p role="alert" className="text-sm text-destructive">Hồ sơ không khả dụng trong phạm vi hiện tại.</p>
        ) : (
          <>
            <dl className="grid gap-3 rounded-md border p-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Mã hồ sơ đền bù</dt><dd className="font-mono">{visibleRecord.id}</dd></div>
              <div><dt className="text-muted-foreground">Hồ sơ sự cố</dt><dd>{incidentCode || visibleRecord.incident_id || "—"}</dd></div>
              <div><dt className="text-muted-foreground">Vận đơn</dt><dd>{shipmentCode || visibleRecord.shipment_id || "—"}</dd></div>
              <div><dt className="text-muted-foreground">Chi nhánh / bưu cục</dt><dd>{recordBranchLabel}</dd></div>
              <div><dt className="text-muted-foreground">Số tiền yêu cầu</dt><dd className="font-semibold">{formatVndCurrency(visibleRecord.claimed_amount)}</dd></div>
              <div><dt className="text-muted-foreground">Trạng thái</dt><dd>{statusLabels[visibleRecord.status]}</dd></div>
            </dl>
            {hasInvalidZeroClaim && (
              <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                Hồ sơ này có số tiền đề xuất bằng <strong>0 ₫</strong> (không hợp lệ về đối soát kế toán). Hệ thống khóa phê duyệt — vui lòng từ chối hồ sơ này và lập đề xuất mới có số tiền hợp lệ.
              </div>
            )}
            <div className="space-y-1 text-sm">
              <h3 className="font-medium">URL chứng từ</h3>
              {visibleRecord.evidence_urls.length === 0 ? <p>Không có chứng từ.</p> : (
                <ul className="space-y-1">{visibleRecord.evidence_urls.map((url, index) => <li className="break-all" key={`${index}:${url}`}>{url}</li>)}</ul>
              )}
            </div>
            {visibleRecord.status !== "proposed" && (
              <p role="status" className="text-sm">Chỉ đề xuất ở trạng thái chờ duyệt mới có thể phê duyệt.</p>
            )}
          </>
        )}
        <form className="space-y-4" onSubmit={(event) => {
          const startGeneration = generation.current;
          void form.handleSubmit((data) => submit(data, startGeneration))(event);
        }} noValidate>
          <fieldset disabled={locked} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="approval-amount" className="text-sm font-medium">Số tiền duyệt (VND) <span aria-hidden="true">*</span></label>
              <Input id="approval-amount" type="text" inputMode="numeric" autoComplete="off" aria-required="true"
                aria-invalid={!!form.formState.errors.approved_amount}
                {...form.register("approved_amount", { onChange: (event: ChangeEvent<HTMLInputElement>) =>
                  clearStaffWhenZero(getValues("allocation_method"), event.target.value, getValues("shared_company_amount")) })} />
              {approvedAmount !== null && approvedAmount > 0 && <p className="text-sm text-muted-foreground">{formatVndCurrency(approvedAmount)}</p>}
              {form.formState.errors.approved_amount && <p role="alert" className="text-sm text-destructive">{form.formState.errors.approved_amount.message}</p>}
            </div>
            <div className="space-y-2">
              <label htmlFor="approval-method" className="text-sm font-medium">Hình thức đền bù <span aria-hidden="true">*</span></label>
              <select id="approval-method" className={selectClass} aria-required="true"
                aria-invalid={!!form.formState.errors.compensation_method} {...form.register("compensation_method")}>
                <option value="">Chọn hình thức đền bù</option>
                <option value="bank_transfer">Chuyển khoản ngân hàng</option>
                <option value="cash_voucher">Phiếu chi tiền mặt</option>
                <option value="invoice_offset">Cấn trừ hóa đơn</option>
              </select>
              {form.formState.errors.compensation_method && <p role="alert" className="text-sm text-destructive">{form.formState.errors.compensation_method.message}</p>}
            </div>
            <div className="space-y-2">
              <label htmlFor="approval-allocation" className="text-sm font-medium">Phân bổ chi phí <span aria-hidden="true">*</span></label>
              <select id="approval-allocation" className={selectClass} aria-required="true"
                aria-invalid={!!form.formState.errors.allocation_method}
                {...form.register("allocation_method", { onChange: (event: ChangeEvent<HTMLSelectElement>) =>
                  clearStaffWhenZero(event.target.value, getValues("approved_amount"), getValues("shared_company_amount")) })}>
                <option value="">Chọn hình thức phân bổ</option>
                <option value="company_100">Công ty chịu 100%</option>
                <option value="staff_100">Nhân viên chịu 100%</option>
                <option value="shared">Công ty và nhân viên cùng chịu</option>
              </select>
              {form.formState.errors.allocation_method && <p role="alert" className="text-sm text-destructive">{form.formState.errors.allocation_method.message}</p>}
            </div>
            {method === "shared" && (
              <div className="space-y-2">
                <label htmlFor="approval-company" className="text-sm font-medium">Phần công ty (VND) <span aria-hidden="true">*</span></label>
                <Input id="approval-company" type="text" inputMode="numeric" autoComplete="off" aria-required="true"
                  aria-invalid={!!form.formState.errors.shared_company_amount}
                  {...form.register("shared_company_amount", { onChange: (event: ChangeEvent<HTMLInputElement>) =>
                    clearStaffWhenZero(getValues("allocation_method"), getValues("approved_amount"), event.target.value) })} />
                {form.formState.errors.shared_company_amount && <p role="alert" className="text-sm text-destructive">{form.formState.errors.shared_company_amount.message}</p>}
              </div>
            )}
            <dl className="grid gap-2 rounded-md border p-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Công ty chịu</dt><dd>{amounts.company === null ? "Chưa xác định" : formatVndCurrency(amounts.company)}</dd></div>
              <div><dt className="text-muted-foreground">Nhân viên chịu</dt><dd>{amounts.staff === null ? "Chưa xác định" : formatVndCurrency(amounts.staff)}</dd></div>
              <div><dt className="text-muted-foreground">Tổng phân bổ</dt><dd>{total === null ? "Chưa xác định" : formatVndCurrency(total)}</dd></div>
              <div><dt className="text-muted-foreground">Thiếu / vượt</dt><dd>{excess !== null ? `Vượt ${formatVndCurrency(excess)}` : total === null ? "Chưa đủ dữ liệu" : "0 ₫"}</dd></div>
            </dl>
            {amounts.staff !== null && amounts.staff > 0 && (
              <div className="space-y-2">
                <label htmlFor="approval-staff" className="text-sm font-medium">Nhân viên chịu trách nhiệm <span aria-hidden="true">*</span></label>
                <select id="approval-staff" className={selectClass} aria-required="true"
                  aria-invalid={invalidStaff || !!form.formState.errors.responsible_user_id}
                  {...form.register("responsible_user_id")}>
                  <option value="">Chọn nhân viên</option>
                  {eligibleStaff.map((person) => <option key={person.id} value={person.id}>{person.employee_code} — {person.full_name}</option>)}
                </select>
                {invalidStaff && <p role="alert" className="text-sm text-destructive">Nhân viên đã chọn không còn khả dụng.</p>}
                {form.formState.errors.responsible_user_id && <p role="alert" className="text-sm text-destructive">{form.formState.errors.responsible_user_id.message}</p>}
              </div>
            )}
          </fieldset>
          {visibleRecord?.status === "proposed" && onReject && !disabled && (
            <div className="space-y-2 rounded-md border p-3">
              {!rejectOpen ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Hồ sơ sai số tiền hoặc không đủ điều kiện đền bù?</span>
                  <Button type="button" variant="outline" size="sm" onClick={() => { setRejectOpen(true); setServiceError(""); }}>
                    <Ban className="mr-1.5 h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                    Từ chối hồ sơ
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <label htmlFor="reject-compensation-reason" className="text-sm font-medium">Lý do từ chối hồ sơ *</label>
                  <Input
                    id="reject-compensation-reason"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="VD: Hồ sơ đề xuất 0đ không hợp lệ, đề nghị lập lại..."
                    disabled={submitting}
                  />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" size="sm" disabled={submitting} onClick={() => setRejectOpen(false)}>Đóng</Button>
                    <Button type="button" variant="destructive" size="sm" disabled={submitting} onClick={() => void handleRejectSubmit()}>
                      Xác nhận từ chối
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
          {serviceError && <p role="alert" className="text-sm text-destructive">{serviceError}</p>}
          {disabled && <p className="text-sm text-muted-foreground">Bạn chưa được phép phê duyệt đề xuất đền bù.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>Hủy bỏ</Button>
            <Button type="submit" disabled={locked || invalidStaff}>
              <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" />
              {submitting ? "Đang gửi..." : "Phê duyệt"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}