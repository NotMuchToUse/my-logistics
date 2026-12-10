import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { EmptyState } from "@/components/shared/EmptyState";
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
import { demoCompensationProposalSchema } from "../schemas/compensations.schema";
import type {
  DemoBranchScope,
  DemoCompensation,
  DemoCompensationProposal,
  DemoIncident,
} from "../types/compensations.types";
type ProposalInput = Pick<
  DemoCompensationProposal,
  "incident_id" | "claimed_amount" | "evidence_urls"
>;
export interface CompensationProposalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  incidents: readonly DemoIncident[];
  scope: DemoBranchScope | null;
  sessionKey: string;
  shipmentCodes?: Readonly<Record<string, string>>;
  branchNames?: Record<number, string>;
  disabled?: boolean;
  onCloseAutoFocus?: DialogContentProps["onCloseAutoFocus"];
  onCreate: (
    input: ProposalInput,
  ) => DemoCompensationResult<DemoCompensation> | Promise<DemoCompensationResult<DemoCompensation>>;
}
const formSchema = z.object({
  incident_id: demoCompensationProposalSchema.shape.incident_id,
  claimed_amount: z
    .string()
    .regex(/^[0-9]+$/, "Nhập số tiền VND nguyên dương, chỉ gồm chữ số.")
    .refine((value) => Number.isSafeInteger(Number(value)) && Number(value) > 0, {
      error: "Số tiền phải là số nguyên dương trong giới hạn an toàn.",
    }),
  evidence_urls: demoCompensationProposalSchema.shape.evidence_urls,
});
type ProposalForm = z.infer<typeof formSchema>;
const emptyForm: ProposalForm = { incident_id: "", claimed_amount: "", evidence_urls: [] };
const selectClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export function CompensationProposalDialog(props: CompensationProposalDialogProps) {
  const scope = props.scope;
  const key = JSON.stringify([
    props.open,
    props.sessionKey,
    scope?.scope_type,
    scope?.branch_id,
    scope?.warehouse_id,
  ]);
  return <ProposalDialogSession key={key} {...props} />;
}
function ProposalDialogSession({
  open,
  onOpenChange,
  incidents,
  scope,
  shipmentCodes,
  branchNames,
  disabled = false,
  onCloseAutoFocus,
  onCreate,
}: CompensationProposalDialogProps) {
  const form = useForm<ProposalForm>({
    resolver: zodResolver(formSchema),
    defaultValues: emptyForm,
  });
  const { reset, setError, clearErrors, setValue, getValues } = form;
  const incidentId = useWatch({ control: form.control, name: "incident_id" });
  const amount = useWatch({ control: form.control, name: "claimed_amount" });
  const evidenceUrls = useWatch({ control: form.control, name: "evidence_urls" });
  const [evidenceInput, setEvidenceInput] = useState("");
  const [evidenceError, setEvidenceError] = useState("");
  const [serviceError, setServiceError] = useState("");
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
  const allowedIncidents = !scope
    ? []
    : isGlobalScope
      ? incidents
      : (scope.scope_type === "branch" || scope.scope_type === "post_office") && scope.branch_id !== null
        ? incidents.filter((incident) => !incident.branch_id || incident.branch_id === String(scope.branch_id))
        : [];
  const selected = allowedIncidents.find((incident) => incident.id === incidentId);
  const locked = disabled || submitting;
  const numericAmount = /^[0-9]+$/.test(amount) ? Number(amount) : NaN;
  const formattedAmount = Number.isSafeInteger(numericAmount) && numericAmount > 0
    ? formatVndCurrency(numericAmount)
    : null;
  function addEvidence() {
    const parsed = demoCompensationProposalSchema.shape.evidence_urls.safeParse([
      ...getValues("evidence_urls"),
      evidenceInput,
    ]);
    if (!parsed.success) {
      setEvidenceError(parsed.error.issues[0]?.message ?? "URL chứng từ không hợp lệ.");
      return;
    }
    setValue("evidence_urls", parsed.data, { shouldValidate: true });
    setEvidenceInput("");
    setEvidenceError("");
  }
  async function submit(data: ProposalForm) {
    if (submittingRef.current || disabled || !open) return;
    if (evidenceInput.length > 0) {
      setEvidenceError("Hãy thêm URL chứng từ hoặc xóa nội dung đang nhập.");
      return;
    }
    const incident = allowedIncidents.find((item) => item.id === data.incident_id);
    if (!incident || !scope) {
      setError("incident_id", { message: "Sự cố không còn khả dụng trong phạm vi hiện tại." });
      return;
    }
    const parsed = demoCompensationProposalSchema.safeParse({
      incident_id: incident.id,
      shipment_id: incident.shipment_id,
      scope: {
        scope_type: scope.scope_type,
        branch_id: scope.branch_id,
        warehouse_id: scope.warehouse_id,
      },
      claimed_amount: Number(data.claimed_amount),
      evidence_urls: data.evidence_urls,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "incident_id" || field === "claimed_amount" || field === "evidence_urls") {
          setError(field, { message: issue.message });
        } else {
          setServiceError("Thông tin sự cố hoặc phạm vi không hợp lệ.");
        }
      }
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setServiceError("");
    const submittedGeneration = generation.current;
    const stillCurrent = () =>
      mounted.current && generation.current === submittedGeneration;
    try {
      const result = await onCreate({
        incident_id: parsed.data.incident_id,
        claimed_amount: parsed.data.claimed_amount,
        evidence_urls: [...parsed.data.evidence_urls],
      });
      if (!stillCurrent()) return;
      if (!result.ok) {
        setServiceError(result.message);
        for (const issue of result.issues ?? []) {
          const field = issue.field.split(".")[0];
          if (field === "incident_id" || field === "claimed_amount" || field === "evidence_urls") {
            setError(field, { message: issue.message });
          }
        }
        return;
      }
      reset(emptyForm);
      setEvidenceInput("");
      setEvidenceError("");
      onOpenChange(false);
    } catch {
      if (stillCurrent()) setServiceError("Không thể gửi đề xuất đền bù. Vui lòng thử lại.");
    } finally {
      submittingRef.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }
  const selectedBranchNum = selected && /^\d+$/.test(selected.branch_id) ? Number(selected.branch_id) : null;
  const selectedBranchLabel = selectedBranchNum !== null
    ? (branchNames?.[selectedBranchNum] ?? `Chi nhánh #${selectedBranchNum}`)
    : "—";
  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!submittingRef.current) onOpenChange(next);
    }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto" showCloseButton={!submitting} onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Lập đề xuất đền bù</DialogTitle>
          <DialogDescription>Chọn sự cố và nhập thông tin đề xuất đền bù.</DialogDescription>
        </DialogHeader>
        {allowedIncidents.length === 0 && (
          <EmptyState title="Không có sự cố đủ điều kiện" description="Chưa có sự cố khả dụng trong phạm vi hiện tại." />
        )}
        <form className="space-y-4" onSubmit={(event) => void form.handleSubmit(submit)(event)} noValidate>
          <fieldset disabled={locked} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="compensation-incident" className="text-sm font-medium">Hồ sơ sự cố <span aria-hidden="true">*</span></label>
              <select id="compensation-incident" className={selectClass} aria-required="true"
                aria-invalid={!!form.formState.errors.incident_id} {...form.register("incident_id")}>
                <option value="">Chọn sự cố</option>
                {allowedIncidents.map((incident) => (
                  <option key={incident.id} value={incident.id}>
                    {incident.incident_code}{incident.tracking_code ? ` · ${incident.tracking_code}` : ""}
                  </option>
                ))}
              </select>
              {form.formState.errors.incident_id && <p role="alert" className="text-sm text-destructive">{form.formState.errors.incident_id.message}</p>}
            </div>
            {selected && (
              <dl className="grid gap-3 rounded-md border p-3 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Sự cố</dt><dd>{selected.incident_code}</dd></div>
                <div><dt className="text-muted-foreground">Mã vận đơn</dt><dd>{selected.tracking_code || shipmentCodes?.[selected.shipment_id] || selected.shipment_id}</dd></div>
                <div><dt className="text-muted-foreground">Chi nhánh / bưu cục</dt><dd>{selectedBranchLabel}</dd></div>
              </dl>
            )}
            <div className="space-y-2">
              <label htmlFor="compensation-amount" className="text-sm font-medium">Số tiền yêu cầu (VND) <span aria-hidden="true">*</span></label>
              <Input id="compensation-amount" type="text" inputMode="numeric" autoComplete="off"
                aria-required="true" aria-invalid={!!form.formState.errors.claimed_amount}
                {...form.register("claimed_amount")} />
              {formattedAmount && <p className="text-sm text-muted-foreground">{formattedAmount}</p>}
              {form.formState.errors.claimed_amount && <p role="alert" className="text-sm text-destructive">{form.formState.errors.claimed_amount.message}</p>}
            </div>
            <section className="space-y-2">
              <label htmlFor="compensation-evidence" className="text-sm font-medium">URL chứng từ (không bắt buộc)</label>
              <p className="text-xs text-muted-foreground">Nhập đường dẫn URL HTTPS hợp lệ của chứng từ.</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input id="compensation-evidence" type="text" value={evidenceInput}
                  onChange={(event) => { setEvidenceInput(event.target.value); setEvidenceError(""); }}
                  placeholder="https://..." />
                <Button type="button" variant="outline" onClick={addEvidence}><Plus className="mr-2 h-4 w-4" aria-hidden="true" />Thêm URL</Button>
              </div>
              {evidenceError && <p role="alert" className="text-sm text-destructive">{evidenceError}</p>}
              {form.formState.errors.evidence_urls?.message && <p role="alert" className="text-sm text-destructive">{form.formState.errors.evidence_urls.message}</p>}
              <ul className="space-y-2">
                {evidenceUrls.map((url, index) => (
                  <li key={url} className="flex items-start gap-2 rounded-md border p-2">
                    <span className="min-w-0 flex-1 break-all text-sm">{url}</span>
                    <Button type="button" variant="outline" size="sm" aria-label={`Xóa chứng từ ${index + 1}`} onClick={() => {
                      setValue("evidence_urls", evidenceUrls.filter((_, itemIndex) => itemIndex !== index), { shouldValidate: true });
                      clearErrors("evidence_urls");
                      setEvidenceError("");
                    }}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
                  </li>
                ))}
              </ul>
            </section>
          </fieldset>
          {serviceError && <p role="alert" className="text-sm text-destructive">{serviceError}</p>}
          {disabled && <p className="text-sm text-muted-foreground">Bạn chưa được phép gửi đề xuất đền bù.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>Hủy bỏ</Button>
            <Button type="submit" disabled={locked || !selected || allowedIncidents.length === 0}>
              {submitting ? "Đang gửi..." : "Gửi đề xuất"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}