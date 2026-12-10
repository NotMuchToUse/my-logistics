import { Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import { USE_MOCK } from "@/core/api/axiosClient";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { formatVndCurrency } from "@/core/utils/formatters";
import {
  approveLiveCompensation,
  createLiveCompensationProposal,
  fetchLiveCompensationsDashboard,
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
};
const selectClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function CompensationsPage() {
  const auth = useAuthStore();
  const branch = useBranchScopeStore();

  const canRead = auth.isAuthenticated && auth.hasPermission("compensation.read");
  const canCreate = auth.isAuthenticated && auth.hasPermission("compensation.create");
  const canApprove = auth.isAuthenticated && auth.hasPermission("compensation.approve");

  const resolvedScope: DemoBranchScope = {
    scope_type: branch.activeScope?.scope_type === "post_office" ? "post_office" : "branch",
    branch_id: branch.activeBranchId ?? branch.activeScope?.branch_id ?? 1,
    warehouse_id: null,
  };

  const [records, setRecords] = useState<DemoCompensation[]>([]);
  const [incidents, setIncidents] = useState<DemoIncident[]>([]);
  const [staff, setStaff] = useState<DemoResponsibleStaff[]>([]);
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
        const data = await fetchLiveCompensationsDashboard(resolvedScope);
        setRecords(data.records);
        setIncidents(data.incidents);
        setStaff(data.staff);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Không thể tải danh sách hồ sơ đền bù.");
    } finally {
      setLoading(false);
    }
  }, [canRead, resolvedScope.branch_id, resolvedScope.scope_type]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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
      const msg = err instanceof Error ? err.message : "Không thể tạo đề xuất đền bù.";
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
      const msg = err instanceof Error ? err.message : "Không thể phê duyệt đề xuất đền bù.";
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
            if (value === "" || value === "proposed" || value === "approved" || value === "paid") setStatus(value);
          }}>
            <option value="">Tất cả trạng thái</option>
            <option value="proposed">Chờ phê duyệt</option>
            <option value="approved">Đã phê duyệt</option>
            <option value="paid">Đã chi trả</option>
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
                  <TableCell>#{record.scope.branch_id}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatVndCurrency(record.claimed_amount)}</TableCell>
                  <TableCell className="whitespace-nowrap">{record.status === "proposed" ? "Chưa duyệt" : formatVndCurrency(record.approved_amount)}</TableCell>
                  <TableCell><Badge variant="outline">{statusLabels[record.status]}</Badge></TableCell>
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
        disabled={!canCreate}
        onCreate={(input) => {
          void handleCreateProposal(input).then((res) => {
            if (!res.ok) setActionError(res.message);
            else setProposalOpen(false);
          });
          return { ok: true, data: {} as DemoCompensation };
        }}
      />

      <CompensationApprovalDialog
        open={approvalRecord !== null}
        onOpenChange={(open) => { if (!open) setApprovalRecord(null); }}
        record={approvalRecord}
        staff={staff}
        scope={resolvedScope}
        sessionKey="live"
        disabled={!canApprove}
        onApprove={(id, input) => {
          void handleApprove(id, input).then((res) => {
            if (!res.ok) setActionError(res.message);
            else setApprovalRecord(null);
          });
          return { ok: true, data: {} as DemoCompensation };
        }}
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
              <div><dt className="text-muted-foreground">Sự cố / Vận đơn</dt><dd>{detailRecord.incident_id} / {detailRecord.shipment_id}</dd></div>
              <div><dt className="text-muted-foreground">Phạm vi</dt><dd>Chi nhánh #{detailRecord.scope.branch_id}</dd></div>
              <div><dt className="text-muted-foreground">Số tiền yêu cầu</dt><dd>{formatVndCurrency(detailRecord.claimed_amount)}</dd></div>
              <div><dt className="text-muted-foreground">Trạng thái</dt><dd>{statusLabels[detailRecord.status]}</dd></div>
              {detailRecord.status !== "proposed" && (
                <div><dt className="text-muted-foreground">Số tiền duyệt</dt><dd>{formatVndCurrency(detailRecord.approved_amount)}</dd></div>
              )}
            </dl>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
