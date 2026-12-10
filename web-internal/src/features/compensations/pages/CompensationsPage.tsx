import { Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/EmptyState";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getApiErrorMessage } from "@/core/api/apiError";
import axiosClient, { USE_MOCK } from "@/core/api/axiosClient";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { formatVndCurrency } from "@/core/utils/formatters";
import {
  approveLiveCompensation,
  createLiveCompensationProposal,
  fetchLiveCompensationsDashboard,
  rejectLiveCompensation,
} from "../api/compensations.live";
import {
  createDemoCompensationService,
  type DemoCompensationAuthContext,
  type DemoCompensationResult,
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
const statusLabels: Record<DemoCompensationStatus, string> = {
  proposed: "Chờ phê duyệt",
  approved: "Đã phê duyệt",
  paid: "Đã chi trả",
  rejected: "Đã từ chối",
};
const selectClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export function CompensationsPage() {
  const auth = useAuthStore();
  const branch = useBranchScopeStore();
  const canRead = auth.isAuthenticated && auth.hasPermission("compensation.read");
  const canCreate = auth.isAuthenticated && auth.hasPermission("compensation.create");
  const canApprove = auth.isAuthenticated && auth.hasPermission("compensation.approve");
  const resolvedScope: DemoBranchScope = branch.activeScope
    ? {
        scope_type: branch.activeScope.scope_type,
        branch_id: branch.activeScope.branch_id,
        warehouse_id: branch.activeScope.warehouse_id,
      }
    : {
        scope_type: "branch",
        branch_id: branch.activeBranchId ?? 1,
        warehouse_id: null,
      };
  const [records, setRecords] = useState<DemoCompensation[]>([]);
  const [incidents, setIncidents] = useState<DemoIncident[]>([]);
  const [staff, setStaff] = useState<DemoResponsibleStaff[]>([]);
  const [branchNames, setBranchNames] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<DemoCompensationStatus | "">("");
  const [proposalOpen, setProposalOpen] = useState(false);
  const [approvalRecord, setApprovalRecord] = useState<DemoCompensation | null>(null);
  const [detailRecord, setDetailRecord] = useState<DemoCompensation | null>(null);
  const loadData = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setLoadError(null);
    try {
      if (USE_MOCK) {
        const readContext = (): DemoCompensationAuthContext => {
          const a = useAuthStore.getState();
          const b = useBranchScopeStore.getState();
          return {
            isMockMode: false,
            isAuthenticated: a.isAuthenticated,
            actorId: a.user?.public_id ?? null,
            token: a.token,
            permissions: a.permissions,
            scopes: b.scopes,
            activeScope: b.activeScope,
            activeBranchId: b.activeBranchId,
            activeWarehouseId: b.activeWarehouseId,
          };
        };
        const mockSvc = createDemoCompensationService(readContext);
        const listRes = mockSvc.list();
        const incRes = mockSvc.listEligibleIncidents();
        const stfRes = mockSvc.listResponsibleStaff();
        if (!listRes.ok) throw new Error(listRes.message);
        setRecords(listRes.data);
        setIncidents(incRes.ok ? incRes.data : []);
        setStaff(stfRes.ok ? stfRes.data : []);
      } else {
        const canReadBranches = useAuthStore.getState().hasPermission("network.read");
        const [data, branchesRes] = await Promise.all([
          fetchLiveCompensationsDashboard(resolvedScope),
          canReadBranches
            ? axiosClient
                .get<{ data: Array<{ id: number; name: string }> }>("/api/v1/branches", {
                  params: { page: 1, per_page: 100 },
                })
                .catch(() => ({ data: { data: [] } }))
            : Promise.resolve({ data: { data: [] } }),
        ]);
        const nextBranchNames: Record<number, string> = {};
        for (const s of useBranchScopeStore.getState().scopes) {
          if (s.branch_id && s.branch_name) nextBranchNames[s.branch_id] = s.branch_name;
        }
        for (const b of branchesRes.data.data ?? []) {
          if (b.id && b.name) nextBranchNames[b.id] = b.name;
        }
        setBranchNames(nextBranchNames);
        setRecords(data.records);
        setIncidents(data.incidents);
        setStaff(data.staff);
      }
    } catch (err) {
      setLoadError(getApiErrorMessage(err, "Không thể tải danh sách hồ sơ đền bù."));
    } finally {
      setLoading(false);
    }
  }, [canRead, resolvedScope.branch_id, resolvedScope.scope_type, resolvedScope.warehouse_id]);
  useEffect(() => {
    void loadData();
  }, [loadData]);
  const shipmentCodes = useMemo(() => {
    const map: Record<string, string> = {};
    for (const inc of incidents) {
      if (inc.shipment_id && inc.tracking_code) map[inc.shipment_id] = inc.tracking_code;
    }
    return map;
  }, [incidents]);
  if (!canRead) {
    return (
      <section className="min-w-0 space-y-6">
        <header className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Quản lý đền bù sự cố</h1>
        </header>
        <EmptyState title="Không có quyền xem hồ sơ đền bù" description="Vui lòng đăng nhập bằng tài khoản có quyền xem." />
      </section>
    );
  }
  const formatBranchLabel = (branchId: number | null) =>
    branchId !== null ? (branchNames[branchId] ?? `Chi nhánh #${branchId}`) : "Toàn hệ thống";
  const search = query.trim().toLocaleLowerCase("vi");
  const filtered = records.filter((record) =>
    (!status || record.status === status) &&
    (!search || [record.id, record.incident_id, record.shipment_id, formatBranchLabel(record.scope.branch_id), statusLabels[record.status]]
      .some((value) => value.toLocaleLowerCase("vi").includes(search))));
  const counts = [
    ["Tổng hồ sơ", records.length],
    ["Chờ phê duyệt", records.filter((record) => record.status === "proposed").length],
    ["Đã phê duyệt", records.filter((record) => record.status === "approved").length],
    ["Đã chi trả", records.filter((record) => record.status === "paid").length],
  ];
  async function handleCreateProposal(input: ProposalInput): Promise<DemoCompensationResult<DemoCompensation>> {
    try {
      await createLiveCompensationProposal(input, incidents, branch.activeBranchId);
      setActionError("");
      await loadData();
      return {
        ok: true,
        data: {
          id: "NEW",
          incident_id: input.incident_id,
          shipment_id: "",
          scope: resolvedScope,
          claimed_amount: input.claimed_amount,
          evidence_urls: input.evidence_urls,
          status: "proposed",
        },
      };
    } catch (err) {
      const msg = getApiErrorMessage(err, "Không thể tạo đề xuất đền bù.");
      return { ok: false, code: "VALIDATION_FAILED", message: msg };
    }
  }
  async function handleApprove(id: string, input: DemoCompensationApproval): Promise<DemoCompensationResult<DemoCompensation>> {
    try {
      await approveLiveCompensation(id, input);
      setActionError("");
      await loadData();
      const target = records.find((r) => r.id === id) ?? records[0];
      return {
        ok: true,
        data: {
          ...target,
          ...input,
          status: "approved",
          approved_by: auth.user?.full_name ?? "Quản lý",
        } as DemoCompensation,
      };
    } catch (err) {
      const msg = getApiErrorMessage(err, "Không thể phê duyệt đề xuất đền bù.");
      return { ok: false, code: "VALIDATION_FAILED", message: msg };
    }
  }
  async function handleReject(id: string, rejectReason: string): Promise<DemoCompensationResult<DemoCompensation>> {
    try {
      await rejectLiveCompensation(id, rejectReason);
      setActionError("");
      await loadData();
      const target = records.find((r) => r.id === id) ?? records[0];
      return {
        ok: true,
        data: {
          ...target,
          status: "rejected",
          reject_reason: rejectReason,
        } as DemoCompensation,
      };
    } catch (err) {
      const msg = getApiErrorMessage(err, "Không thể từ chối đề xuất đền bù.");
      return { ok: false, code: "VALIDATION_FAILED", message: msg };
    }
  }
  return (
    <section className="min-w-0 space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Quản lý đền bù sự cố</h1>
        <p className="text-sm text-muted-foreground">Theo dõi đề xuất, phê duyệt và phân bổ chi phí đền bù.</p>
      </header>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => { setActionError(""); void loadData(); }} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />Làm mới
        </Button>
        {canCreate && (
          <Button type="button" onClick={() => setProposalOpen(true)}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />Lập đề xuất
          </Button>
        )}
      </div>
      {loadError && (
        <div role="alert" className="space-y-3 rounded-md border border-destructive/40 p-4 text-sm text-destructive">
          <p>{loadError}</p>
          <Button type="button" variant="outline" onClick={() => void loadData()}>Thử lại</Button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {counts.map(([label, count]) => (
          <div key={String(label)} className="rounded-md border p-4">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="text-2xl font-semibold">{count}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-3 rounded-md border p-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="compensation-search">Tìm hồ sơ, sự cố hoặc vận đơn</label>
          <Input id="compensation-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nhập mã hồ sơ hoặc mã vận đơn" />
        </div>
        <div className="space-y-2">
          <label htmlFor="compensation-status">Trạng thái</label>
          <select id="compensation-status" className={selectClass} value={status} onChange={(event) => {
            const value = event.target.value;
            if (value === "" || value === "proposed" || value === "approved" || value === "paid" || value === "rejected") setStatus(value);
          }}>
            <option value="">Tất cả trạng thái</option>
            <option value="proposed">Chờ phê duyệt</option>
            <option value="approved">Đã phê duyệt</option>
            <option value="paid">Đã chi trả</option>
            <option value="rejected">Đã từ chối</option>
          </select>
        </div>
      </div>
      {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
      {filtered.length === 0 ? (
        <EmptyState
          title={records.length ? "Không có kết quả phù hợp" : "Chưa có hồ sơ đền bù"}
          description={records.length ? "Thử thay đổi từ khóa hoặc bộ lọc." : "Chưa có hồ sơ đền bù trong phạm vi hiện tại."}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                {["Hồ sơ", "Sự cố", "Vận đơn", "Chi nhánh", "Tiền yêu cầu", "Tiền duyệt", "Trạng thái", "Thao tác"].map((label) => (
                  <TableHead key={label} className="whitespace-nowrap">{label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((record) => (
                <TableRow key={record.id}>
                  <TableCell className="font-mono">{record.id}</TableCell>
                  <TableCell>{record.incident_id || "—"}</TableCell>
                  <TableCell>{record.shipment_id || "—"}</TableCell>
                  <TableCell>{formatBranchLabel(record.scope.branch_id)}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatVndCurrency(record.claimed_amount)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {record.status === "approved" || record.status === "paid"
                      ? formatVndCurrency(record.approved_amount)
                      : record.status === "rejected"
                        ? "—"
                        : "Chưa duyệt"}
                  </TableCell>
                  <TableCell><Badge variant="outline" className="whitespace-nowrap">{statusLabels[record.status]}</Badge></TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => setDetailRecord(record)}>Chi tiết</Button>
                      {canApprove && record.status === "proposed" && (
                        <Button type="button" size="sm" onClick={() => setApprovalRecord(record)}>Phê duyệt</Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <CompensationProposalDialog
        open={proposalOpen}
        onOpenChange={setProposalOpen}
        incidents={incidents}
        scope={resolvedScope}
        sessionKey="live"
        shipmentCodes={shipmentCodes}
        branchNames={branchNames}
        disabled={!canCreate}
        onCreate={(input) => handleCreateProposal(input)}
      />
      <CompensationApprovalDialog
        open={approvalRecord !== null}
        onOpenChange={(open) => { if (!open) setApprovalRecord(null); }}
        record={approvalRecord}
        staff={staff}
        scope={resolvedScope}
        sessionKey="live"
        branchNames={branchNames}
        disabled={!canApprove}
        onApprove={(id, input) => handleApprove(id, input)}
        onReject={(id, reason) => handleReject(id, reason)}
      />
      <Dialog open={detailRecord !== null} onOpenChange={(open) => { if (!open) setDetailRecord(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Chi tiết hồ sơ đền bù</DialogTitle>
            <DialogDescription>Thông tin chi tiết hồ sơ đền bù sự cố.</DialogDescription>
          </DialogHeader>
          {detailRecord && (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Hồ sơ</dt><dd className="font-mono">{detailRecord.id}</dd></div>
              <div><dt className="text-muted-foreground">Sự cố / Vận đơn</dt><dd>{detailRecord.incident_id || "—"} / {detailRecord.shipment_id || "—"}</dd></div>
              <div><dt className="text-muted-foreground">Phạm vi</dt><dd>{formatBranchLabel(detailRecord.scope.branch_id)}</dd></div>
              <div><dt className="text-muted-foreground">Số tiền yêu cầu</dt><dd>{formatVndCurrency(detailRecord.claimed_amount)}</dd></div>
              <div><dt className="text-muted-foreground">Trạng thái</dt><dd>{statusLabels[detailRecord.status]}</dd></div>
              {(detailRecord.status === "approved" || detailRecord.status === "paid") && (
                <div><dt className="text-muted-foreground">Số tiền duyệt</dt><dd>{formatVndCurrency(detailRecord.approved_amount)}</dd></div>
              )}
              {detailRecord.status === "rejected" && detailRecord.reject_reason && (
                <div className="sm:col-span-2"><dt className="text-muted-foreground">Lý do từ chối</dt><dd className="text-destructive">{detailRecord.reject_reason}</dd></div>
              )}
            </dl>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}