import { Plus, RefreshCw } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { EmptyState } from "@/components/shared/EmptyState";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { USE_MOCK } from "@/core/api/axiosClient";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { formatVndCurrency } from "@/core/utils/formatters";
import {
  createDemoCompensationService,
  type DemoCompensationAuthContext,
  type DemoCompensationResult,
  type DemoCompensationService,
} from "../api/compensations.mock";
import { CompensationApprovalDialog } from "../components/CompensationApprovalDialog";
import { CompensationProposalDialog } from "../components/CompensationProposalDialog";
import type {
  DemoBranchScope,
  DemoCompensation,
  DemoCompensationApproval,
  DemoCompensationProposal,
  DemoCompensationStatus,
  DemoIncident,
  DemoResponsibleStaff,
} from "../types/compensations.types";

type ProposalInput = Pick<DemoCompensationProposal, "incident_id" | "claimed_amount" | "evidence_urls">;
type Permission = "compensation.read" | "compensation.create" | "compensation.approve";
type Failure = Extract<DemoCompensationResult<never>, { ok: false }>;
type DashboardData = {
  records: DemoCompensation[];
  incidents: DemoIncident[];
  staff: DemoResponsibleStaff[];
};
type DialogFocusTarget = {
  trigger: HTMLButtonElement;
  revision: number;
  signature: string;
};

const statusLabels: Record<DemoCompensationStatus, string> = {
  proposed: "Chờ phê duyệt",
  approved: "Đã phê duyệt",
  paid: "Đã chi trả",
};
const methodLabels = {
  bank_transfer: "Chuyển khoản ngân hàng",
  cash_voucher: "Phiếu chi tiền mặt",
  invoice_offset: "Cấn trừ hóa đơn",
};
const allocationLabels = {
  company_100: "Công ty chịu 100%",
  staff_100: "Nhân viên chịu 100%",
  shared: "Công ty và nhân viên cùng chịu",
};
const selectClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function readContext(): DemoCompensationAuthContext {
  const auth = useAuthStore.getState();
  const branch = useBranchScopeStore.getState();
  return {
    isMockMode: USE_MOCK,
    isAuthenticated: auth.isAuthenticated,
    actorId: auth.user?.public_id ?? null,
    token: auth.token,
    permissions: auth.permissions,
    scopes: branch.scopes,
    activeScope: branch.activeScope,
    activeBranchId: branch.activeBranchId,
    activeWarehouseId: branch.activeWarehouseId,
  };
}

function scopeKey(scope: DemoBranchScope): string {
  return JSON.stringify([scope.scope_type, scope.branch_id, scope.warehouse_id]);
}

function contextSignature(context: DemoCompensationAuthContext): string {
  return JSON.stringify([
    context.isMockMode,
    context.isAuthenticated,
    context.actorId,
    context.token,
    [...context.permissions].sort(),
    context.activeScope ? scopeKey(context.activeScope) : null,
    context.activeBranchId,
    context.activeWarehouseId,
    context.scopes.map(scopeKey).sort(),
  ]);
}

function hasPermission(context: DemoCompensationAuthContext, permission: Permission): boolean {
  return context.permissions.includes("*") || context.permissions.includes(permission);
}

function hasValidScope(context: DemoCompensationAuthContext): boolean {
  const scope = context.activeScope;
  return scope !== null &&
    (scope.scope_type === "branch" || scope.scope_type === "post_office") &&
    scope.branch_id !== null && Number.isSafeInteger(scope.branch_id) &&
    scope.branch_id > 0 && scope.warehouse_id === null &&
    context.activeBranchId === scope.branch_id &&
    context.activeWarehouseId === scope.warehouse_id &&
    context.scopes.some((granted) => scopeKey(granted) === scopeKey(scope));
}

function readDashboard(service: DemoCompensationService): DemoCompensationResult<DashboardData> {
  const records = service.list();
  if (!records.ok) return records;
  const incidents = service.listEligibleIncidents();
  if (!incidents.ok) return incidents;
  const staff = service.listResponsibleStaff();
  if (!staff.ok) return staff;
  return { ok: true, data: { records: records.data, incidents: incidents.data, staff: staff.data } };
}

function staleResult(): Failure {
  return { ok: false, code: "SESSION_CHANGED", message: "Phiên hoặc phạm vi đã thay đổi. Vui lòng mở lại Demo." };
}

export function CompensationsPage() {
  const auth = useAuthStore();
  const branch = useBranchScopeStore();
  const context: DemoCompensationAuthContext = {
    isMockMode: USE_MOCK,
    isAuthenticated: auth.isAuthenticated,
    actorId: auth.user?.public_id ?? null,
    token: auth.token,
    permissions: auth.permissions,
    scopes: branch.scopes,
    activeScope: branch.activeScope,
    activeBranchId: branch.activeBranchId,
    activeWarehouseId: branch.activeWarehouseId,
  };
  const signature = contextSignature(context);
  const initialSignature = useRef(signature);
  const revisionRef = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [revision, setRevision] = useState(0);

  useLayoutEffect(() => {
    let previous = initialSignature.current;
    const check = (force = false) => {
      const current = contextSignature(readContext());
      if (force || current !== previous) {
        previous = current;
        revisionRef.current += 1;
        setRevision(revisionRef.current);
      }
    };
    const unsubscribeAuth = useAuthStore.subscribe(() => check(true));
    const unsubscribeBranch = useBranchScopeStore.subscribe(() => check());
    check();
    return () => {
      unsubscribeAuth();
      unsubscribeBranch();
    };
  }, []);

  const allowed = context.isAuthenticated && !!context.actorId?.trim() &&
    !!context.token && hasPermission(context, "compensation.read");
  return (
    <section className="min-w-0 space-y-6">
      <header className="space-y-1">
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight sm:text-2xl">Quản lý đền bù sự cố</h1>
        <p className="text-sm text-muted-foreground">Theo dõi đề xuất, phê duyệt và phân bổ chi phí đền bù.</p>
      </header>
      {!USE_MOCK ? (
        <p role="status" className="rounded-md border p-4 text-sm">
          Chức năng chưa khả dụng — chờ tích hợp API và phân quyền.
        </p>
      ) : !allowed ? (
        <EmptyState title="Không có quyền xem hồ sơ đền bù" description="Vui lòng đăng nhập bằng tài khoản có quyền xem." />
      ) : !hasValidScope(context) ? (
        <EmptyState title="Phạm vi không hợp lệ" description="Vui lòng chọn chi nhánh hoặc bưu cục được cấp." />
      ) : (
        <CompensationsSession
          key={revision}
          revision={revision}
          signature={signature}
          scope={context.activeScope}
          canCreate={hasPermission(context, "compensation.create")}
          canApprove={hasPermission(context, "compensation.approve")}
          isRevisionCurrent={(value) => revisionRef.current === value}
          getFocusFallback={() => headingRef.current}
        />
      )}
    </section>
  );
}

interface SessionProps {
  revision: number;
  signature: string;
  scope: DemoBranchScope | null;
  canCreate: boolean;
  canApprove: boolean;
  isRevisionCurrent: (revision: number) => boolean;
  getFocusFallback: () => HTMLElement | null;
}

function CompensationsSession({ revision, signature, scope, canCreate, canApprove, isRevisionCurrent, getFocusFallback }: SessionProps) {
  const [boundSignature] = useState(signature);
  const [service] = useState(() => createDemoCompensationService(readContext));
  const [dashboard, setDashboard] = useState(() => readDashboard(service));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<DemoCompensationStatus | "">("");
  const [proposalOpen, setProposalOpen] = useState(false);
  const [approvalRecord, setApprovalRecord] = useState<DemoCompensation | null>(null);
  const [detailRecord, setDetailRecord] = useState<DemoCompensation | null>(null);
  const [actionError, setActionError] = useState("");
  const [proposalFocus, setProposalFocus] = useState<DialogFocusTarget | null>(null);
  const [approvalFocus, setApprovalFocus] = useState<DialogFocusTarget | null>(null);
  const [detailFocus, setDetailFocus] = useState<DialogFocusTarget | null>(null);
  const activeDialog = useRef<DialogFocusTarget | null>(null);
  const latestDialog = useRef<DialogFocusTarget | null>(null);
  const mounted = useRef(false);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function isCurrent(): boolean {
    return mounted.current && isRevisionCurrent(revision) &&
      contextSignature(readContext()) === boundSignature;
  }

  function rememberTrigger(trigger: HTMLButtonElement): DialogFocusTarget {
    const target = { trigger, revision, signature: boundSignature };
    activeDialog.current = target;
    latestDialog.current = target;
    return target;
  }

  function restoreFocus(event: Event, target: DialogFocusTarget | null) {
    if (!target || !isCurrent() || target.revision !== revision ||
        target.signature !== boundSignature || activeDialog.current ||
        latestDialog.current !== target) return;

    const canFocus = (element: HTMLElement | null): element is HTMLElement => {
      if (!element?.isConnected || element.matches(":disabled") ||
          element.closest("[hidden], [inert], [aria-hidden='true']") ||
          element.getClientRects().length === 0) return false;
      return getComputedStyle(element).visibility === "visible";
    };
    const destination = canFocus(target.trigger)
      ? target.trigger
      : getFocusFallback();
    if (!canFocus(destination)) return;
    destination.focus({ preventScroll: true });
    if (document.activeElement === destination) event.preventDefault();
  }

  function checkPermission(permission: Permission): Failure | null {
    if (!isCurrent()) return staleResult();
    const current = readContext();
    if (!current.isMockMode) return { ok: false, code: "MOCK_DISABLED", message: "Chế độ Mock đang tắt." };
    if (!current.isAuthenticated || !current.actorId?.trim() || !current.token ||
        !hasPermission(current, "compensation.read") || !hasPermission(current, permission)) {
      return { ok: false, code: "PERMISSION_DENIED", message: "Bạn không có quyền thực hiện thao tác này." };
    }
    if (!hasValidScope(current)) return { ok: false, code: "INVALID_SCOPE", message: "Phạm vi không hợp lệ hoặc chưa được cấp." };
    return null;
  }

  function refresh() {
    const denied = checkPermission("compensation.read");
    if (denied) return;
    const result = readDashboard(service);
    if (!isCurrent()) return;
    setDashboard(result);
    if (detailRecord) {
      const detail = service.detail(detailRecord.id);
      if (detail.ok) setDetailRecord(detail.data);
      else {
        setDetailRecord(null);
        setActionError(detail.message);
      }
    }
  }

  function createProposal(input: ProposalInput): DemoCompensationResult<DemoCompensation> {
    const denied = checkPermission("compensation.create");
    if (denied) return denied;
    const result = service.createProposal(input);
    if (!isCurrent()) return staleResult();
    if (result.ok) {
      setActionError("");
      refresh();
    }
    return result;
  }

  function approve(id: string, input: DemoCompensationApproval): DemoCompensationResult<DemoCompensation> {
    const denied = checkPermission("compensation.approve");
    if (denied) return denied;
    const result = service.approve(id, input);
    if (!isCurrent()) return staleResult();
    if (result.ok) {
      setActionError("");
      refresh();
    }
    return result;
  }

  function showDetail(id: string, trigger: HTMLButtonElement) {
    const denied = checkPermission("compensation.read");
    if (denied) { setActionError(denied.message); return; }
    const result = service.detail(id);
    if (!isCurrent()) return;
    if (result.ok) {
      setActionError("");
      setDetailFocus(rememberTrigger(trigger));
      setDetailRecord(result.data);
    } else setActionError(result.message);
  }

  function showApproval(id: string, trigger: HTMLButtonElement) {
    const denied = checkPermission("compensation.approve");
    if (denied) { setActionError(denied.message); return; }
    const result = service.detail(id);
    if (!isCurrent()) return;
    if (!result.ok) { setActionError(result.message); return; }
    if (result.data.status !== "proposed") {
      setActionError("Chỉ đề xuất chưa được duyệt mới có thể phê duyệt.");
      return;
    }
    setActionError("");
    setApprovalFocus(rememberTrigger(trigger));
    setApprovalRecord(result.data);
  }

  function closeDetail() {
    if (activeDialog.current !== detailFocus) return;
    activeDialog.current = null;
    setDetailRecord(null);
  }

  if (signature !== boundSignature) {
    return <p role="status">Đang thay đổi phiên Demo.</p>;
  }
  if (!dashboard.ok) {
    return <div role="alert" className="space-y-3 rounded-md border p-4 text-sm">
      <p>{dashboard.message}</p>
      <Button type="button" variant="outline" onClick={refresh}>Thử lại</Button>
    </div>;
  }
  const { records, incidents, staff } = dashboard.data;
  const search = query.trim().toLocaleLowerCase("vi");
  const filtered = records.filter((record) =>
    (!status || record.status === status) &&
    (!search || [record.id, record.incident_id, record.shipment_id, String(record.scope.branch_id), statusLabels[record.status]]
      .some((value) => value.toLocaleLowerCase("vi").includes(search))));
  const counts = [
    ["Tổng hồ sơ", records.length],
    ["Chờ phê duyệt", records.filter((record) => record.status === "proposed").length],
    ["Đã phê duyệt", records.filter((record) => record.status === "approved").length],
    ["Đã chi trả", records.filter((record) => record.status === "paid").length],
  ];

  return (
    <>
      <div role="note" className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">DEMO — Không phát sinh giao dịch tài chính thực tế.</p>
        <p>Dữ liệu chỉ tồn tại trong phiên Demo và được khởi tạo lại khi thay đổi xác thực, quyền hoặc phạm vi.</p>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => { setActionError(""); refresh(); }}><RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />Làm mới</Button>
        {canCreate && <Button type="button" onClick={(event) => {
          const denied = checkPermission("compensation.create");
          if (denied) setActionError(denied.message);
          else {
            setProposalFocus(rememberTrigger(event.currentTarget));
            setProposalOpen(true);
          }
        }}><Plus className="mr-2 h-4 w-4" aria-hidden="true" />Lập đề xuất</Button>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {counts.map(([label, count]) => <div key={label} className="rounded-md border p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-semibold">{count}</p></div>)}
      </div>
      <div className="grid gap-3 rounded-md border p-4 sm:grid-cols-2">
        <div className="space-y-2"><label htmlFor="compensation-search">Tìm hồ sơ, sự cố hoặc vận đơn</label><Input id="compensation-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nhập mã hoặc ID Demo" /></div>
        <div className="space-y-2"><label htmlFor="compensation-status">Trạng thái</label><select id="compensation-status" className={selectClass} value={status} onChange={(event) => {
          const value = event.target.value;
          if (value === "" || value === "proposed" || value === "approved" || value === "paid") setStatus(value);
        }}><option value="">Tất cả trạng thái</option><option value="proposed">Chờ phê duyệt</option><option value="approved">Đã phê duyệt</option><option value="paid">Đã chi trả</option></select></div>
      </div>
      {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
      {filtered.length === 0 ? (
        <EmptyState title={records.length ? "Không có kết quả phù hợp" : "Chưa có hồ sơ đền bù"} description={records.length ? "Thử thay đổi từ khóa hoặc bộ lọc." : "Chưa có hồ sơ Demo trong phạm vi hiện tại."} />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader><TableRow>{["Hồ sơ", "Sự cố", "Vận đơn", "Chi nhánh", "Tiền yêu cầu", "Tiền duyệt", "Trạng thái", "Thao tác"].map((label) => <TableHead key={label} className="whitespace-nowrap">{label}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{filtered.map((record) => <TableRow key={record.id}>
              <TableCell className="font-mono">{record.id}</TableCell>
              <TableCell>ID Demo {record.incident_id}</TableCell>
              <TableCell>ID Demo {record.shipment_id}</TableCell>
              <TableCell>ID {record.scope.branch_id}</TableCell>
              <TableCell className="whitespace-nowrap">{formatVndCurrency(record.claimed_amount)}</TableCell>
              <TableCell className="whitespace-nowrap">{record.status === "proposed" ? "Chưa duyệt" : formatVndCurrency(record.approved_amount)}</TableCell>
              <TableCell><Badge variant="outline">{statusLabels[record.status]}</Badge></TableCell>
              <TableCell><div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={(event) => showDetail(record.id, event.currentTarget)}>Chi tiết</Button>{canApprove && record.status === "proposed" && <Button type="button" size="sm" onClick={(event) => showApproval(record.id, event.currentTarget)}>Phê duyệt</Button>}</div></TableCell>
            </TableRow>)}</TableBody>
          </Table>
        </div>
      )}
      <CompensationProposalDialog
        open={proposalOpen}
        onOpenChange={(open) => {
          if (!open) {
            if (activeDialog.current !== proposalFocus) return;
            activeDialog.current = null;
          }
          setProposalOpen(open);
        }}
        incidents={incidents}
        scope={scope}
        sessionKey={String(revision)}
        disabled={!canCreate}
        onCloseAutoFocus={(event) => restoreFocus(event, proposalFocus)}
        onCreate={createProposal}
      />
      <CompensationApprovalDialog
        open={approvalRecord !== null}
        onOpenChange={(open) => {
          if (!open && activeDialog.current === approvalFocus) {
            activeDialog.current = null;
            setApprovalRecord(null);
          }
        }}
        record={approvalRecord}
        staff={staff}
        scope={scope}
        sessionKey={String(revision)}
        disabled={!canApprove}
        onCloseAutoFocus={(event) => restoreFocus(event, approvalFocus)}
        onApprove={approve}
      />
      <Dialog open={detailRecord !== null} onOpenChange={(open) => { if (!open) closeDetail(); }}>
        <DialogContent className="max-w-2xl" onCloseAutoFocus={(event) => restoreFocus(event, detailFocus)}>
          <DialogHeader><DialogTitle>Chi tiết hồ sơ Demo</DialogTitle><DialogDescription>Thông tin chỉ đọc trong phạm vi hiện tại.</DialogDescription></DialogHeader>
          {detailRecord && <>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Hồ sơ</dt><dd>{detailRecord.id}</dd></div>
              <div><dt className="text-muted-foreground">Sự cố / vận đơn</dt><dd>ID Demo {detailRecord.incident_id} / {detailRecord.shipment_id}</dd></div>
              <div><dt className="text-muted-foreground">Phạm vi</dt><dd>{detailRecord.scope.scope_type === "branch" ? "Chi nhánh" : "Bưu cục"} ID {detailRecord.scope.branch_id}</dd></div>
              <div><dt className="text-muted-foreground">Số tiền yêu cầu</dt><dd>{formatVndCurrency(detailRecord.claimed_amount)}</dd></div>
              <div><dt className="text-muted-foreground">Trạng thái</dt><dd>{statusLabels[detailRecord.status]}</dd></div>
              {detailRecord.status !== "proposed" && <>
                <div><dt className="text-muted-foreground">Số tiền duyệt</dt><dd>{formatVndCurrency(detailRecord.approved_amount)}</dd></div>
                <div><dt className="text-muted-foreground">Hình thức đền bù</dt><dd>{methodLabels[detailRecord.compensation_method]}</dd></div>
                <div><dt className="text-muted-foreground">Phân bổ</dt><dd>{allocationLabels[detailRecord.allocation_method]}</dd></div>
                <div><dt className="text-muted-foreground">Công ty chịu</dt><dd>{formatVndCurrency(detailRecord.company_liability_amount)}</dd></div>
                <div><dt className="text-muted-foreground">Nhân viên chịu</dt><dd>{formatVndCurrency(detailRecord.staff_liability_amount)}</dd></div>
                <div><dt className="text-muted-foreground">Nhân viên chịu trách nhiệm</dt><dd>{detailRecord.responsible_user_id ? staff.find((person) => person.id === detailRecord.responsible_user_id)?.full_name ?? `ID Demo ${detailRecord.responsible_user_id}` : "Không có"}</dd></div>
                <div><dt className="text-muted-foreground">Người duyệt</dt><dd>{detailRecord.approved_by}</dd></div>
              </>}
            </dl>
            <div className="space-y-1 text-sm"><h3 className="font-medium">URL chứng từ Demo</h3>{detailRecord.evidence_urls.length ? <ul className="space-y-1">{detailRecord.evidence_urls.map((url, index) => <li className="break-all" key={`${index}:${url}`}>{url}</li>)}</ul> : <p>Không có chứng từ.</p>}</div>
            {detailRecord.status === "approved" && <div className="space-y-2"><Button type="button" disabled>Xác nhận đã chi trả</Button><p className="text-sm text-muted-foreground">Chức năng chi trả chưa khả dụng — Chờ tích hợp API và phân quyền.</p></div>}
          </>}
          <DialogFooter><Button type="button" variant="outline" onClick={closeDetail}>Đóng</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
