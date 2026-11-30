import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  PackageCheck,
  PackageOpen,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/core/api/apiError";
import { canAccessScopeAction } from "@/core/auth/rbacAccess";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { getBranches } from "@/features/network-org/api/network-org.api";
import type { Branch } from "@/features/network-org/types/network-org.types";
import { pricingCatalogApi } from "@/features/pricing-catalog/api/pricing-catalog.api";
import type { ServiceType } from "@/features/pricing-catalog/types/pricing-catalog.types";
import { reportsAnalyticsApi } from "../api/reports-analytics.api";
import type {
  CodDebtRow,
  ReportsData,
  ReportsFilters,
  ShipmentBreakdownRow,
  ShipmentDailyMetric,
} from "../types/reports-analytics.types";
import { exportReport, type ReportExportFormat } from "../utils/reports-export";

const ALL_FILTER = "all";

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDefaultDates(): Pick<ReportsFilters, "from_date" | "to_date"> {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - 6);
  return {
    from_date: toDateInputValue(from),
    to_date: toDateInputValue(to),
  };
}

function formatNumber(value: number): string {
  return value.toLocaleString("vi-VN");
}

function formatCurrency(value: number): string {
  return `${formatNumber(value)} ₫`;
}

function formatPercent(value: number): string {
  return `${value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return date.toLocaleDateString("vi-VN");
}

function toShipmentExportRows(rows: ShipmentBreakdownRow[]) {
  return rows.map((row) => ({
    "Chi nhánh": row.branch_name,
    "Dịch vụ": row.service_name,
    "Tổng vận đơn": row.total_shipments,
    "Giao thành công": row.delivered_shipments,
    "Giao thất bại": row.failed_shipments,
    "Tỷ lệ giao thành công (%)": row.delivery_success_rate,
    "Tổng COD (VND)": row.total_cod,
    "COD chưa đối soát (VND)": row.outstanding_cod,
  }));
}

const COD_STATUS_LABELS: Record<CodDebtRow["status"], string> = {
  pending: "Chưa thu",
  partial: "Thu một phần",
  collected: "Đã thu",
};

function toCodExportRows(rows: CodDebtRow[]) {
  return rows.map((row) => ({
    "Mã vận đơn": row.shipment_code,
    "Chi nhánh": row.branch_name,
    "Dịch vụ": row.service_name,
    "Người nhận": row.recipient_name,
    "COD phải thu (VND)": row.cod_amount,
    "Đã thu (VND)": row.collected_cod,
    "Còn nợ (VND)": row.outstanding_cod,
    "Trạng thái": COD_STATUS_LABELS[row.status],
    "Hạn đối soát": row.due_date,
  }));
}

function ExportButtons({
  onExport,
  canExport,
}: {
  onExport: (format: ReportExportFormat) => void;
  canExport: boolean;
}) {
  if (!canExport) return null;

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onExport("xlsx")}
      >
        <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
        Xuất Excel
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onExport("csv")}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Xuất CSV
      </Button>
    </div>
  );
}

function SummaryChart({ rows }: { rows: ShipmentDailyMetric[] }) {
  const chart = useMemo(() => {
    const width = 840;
    const height = 260;
    const left = 44;
    const right = 42;
    const top = 18;
    const bottom = 38;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const maxShipments = Math.max(1, ...rows.map((row) => row.total_shipments));
    const slotWidth = rows.length > 0 ? plotWidth / rows.length : plotWidth;
    const points = rows.map((row, index) => {
      const x = left + slotWidth * (index + 0.5);
      return {
        ...row,
        x,
        y: top + plotHeight * (1 - Math.min(100, row.delivery_success_rate) / 100),
        barHeight: (row.total_shipments / maxShipments) * plotHeight,
      };
    });
    const labels = points.filter(
      (_, index) =>
        index === 0 ||
        index === points.length - 1 ||
        index % Math.ceil(points.length / 6) === 0,
    );

    return {
      width,
      height,
      left,
      top,
      plotWidth,
      plotHeight,
      slotWidth,
      points,
      labels,
      successPath: points
        .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
        .join(" "),
    };
  }, [rows]);

  if (rows.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">
        Không có dữ liệu trong khoảng thời gian đã chọn.
      </p>
    );
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
          Sản lượng vận đơn
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-0.5 w-4 bg-emerald-600" />
          Tỷ lệ giao thành công
        </span>
      </div>
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          role="img"
          aria-label="Biểu đồ sản lượng và tỷ lệ giao thành công theo ngày"
          className="h-[260px] min-w-[640px] w-full"
        >
          {[0, 0.5, 1].map((ratio) => {
            const y = chart.top + chart.plotHeight * ratio;
            return (
              <line
                key={ratio}
                x1={chart.left}
                x2={chart.left + chart.plotWidth}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.12"
              />
            );
          })}
          {chart.points.map((point) => (
            <rect
              key={`bar-${point.date}`}
              x={point.x - Math.min(22, chart.slotWidth * 0.28)}
              y={chart.top + chart.plotHeight - point.barHeight}
              width={Math.min(44, chart.slotWidth * 0.56)}
              height={point.barHeight}
              rx="3"
              fill="#0ea5e9"
              fillOpacity="0.78"
            >
              <title>{`${formatDate(point.date)}: ${formatNumber(point.total_shipments)} vận đơn`}</title>
            </rect>
          ))}
          <path
            d={chart.successPath}
            fill="none"
            stroke="#059669"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {chart.points.map((point) => (
            <circle
              key={`point-${point.date}`}
              cx={point.x}
              cy={point.y}
              r="3.5"
              fill="#059669"
            >
              <title>{`${formatDate(point.date)}: ${formatPercent(point.delivery_success_rate)} giao thành công`}</title>
            </circle>
          ))}
          {chart.labels.map((point) => (
            <text
              key={`label-${point.date}`}
              x={point.x}
              y={chart.height - 11}
              textAnchor="middle"
              className="fill-muted-foreground"
              fontSize="11"
            >
              {formatDate(point.date)}
            </text>
          ))}
          <text x="4" y={chart.top + 6} className="fill-muted-foreground" fontSize="10">
            {formatNumber(Math.round(Math.max(...rows.map((row) => row.total_shipments))))}
          </text>
          <text
            x={chart.width - 35}
            y={chart.top + 6}
            className="fill-muted-foreground"
            fontSize="10"
          >
            100%
          </text>
        </svg>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof PackageOpen;
}) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 p-5">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 truncate text-2xl font-semibold tracking-tight">
            {value}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
        </div>
        <span className="rounded-md bg-primary/10 p-2 text-primary">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      </CardContent>
    </Card>
  );
}

export function ReportsAnalyticsPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const roles = useAuthStore((state) => state.roles);
  const activeScope = useBranchScopeStore((state) => state.activeScope);
  const scopes = useBranchScopeStore((state) => state.scopes);
  const canExport =
    hasPermission("reports.export") &&
    canAccessScopeAction(activeScope, "operate", roles);
  const [draftDates, setDraftDates] = useState(getDefaultDates);
  const [draftBranchId, setDraftBranchId] = useState(ALL_FILTER);
  const [draftServiceId, setDraftServiceId] = useState(ALL_FILTER);
  const [appliedFilters, setAppliedFilters] = useState<ReportsFilters>(
    getDefaultDates,
  );
  const [branches, setBranches] = useState<Branch[]>([]);
  const [services, setServices] = useState<ServiceType[]>([]);
  const [reports, setReports] = useState<ReportsData | null>(null);
  const [lookupError, setLookupError] = useState("");
  const [reportError, setReportError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      getBranches(),
      pricingCatalogApi.serviceTypes.list({ page: 1, per_page: 100 }),
    ])
      .then(([branchRows, serviceResponse]) => {
        if (!active) return;
        const allowedBranchIds = new Set(
          scopes.flatMap((scope) =>
            scope.branch_id !== null &&
            canAccessScopeAction(scope, "view", roles)
              ? [scope.branch_id]
              : [],
          ),
        );
        const hasBroadScope = scopes.some(
          (scope) =>
            (scope.scope_type === "hq_all" ||
              scope.scope_type === "region_center") &&
            canAccessScopeAction(scope, "view", roles),
        );
        const activeBranches = branchRows.filter(
          (branch) => branch.is_active === 1,
        );
        setBranches(
          hasBroadScope || allowedBranchIds.size === 0
            ? activeBranches
            : activeBranches.filter((branch) =>
                allowedBranchIds.has(branch.id),
              ),
        );
        setServices(
          serviceResponse.data.filter(
            (service) => service.is_active === 1 || service.is_active === true,
          ),
        );
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLookupError(getApiErrorMessage(
          error,
          "Không thể tải danh sách chi nhánh và dịch vụ.",
        ));
      });

    return () => {
      active = false;
    };
  }, [roles, scopes]);

  useEffect(() => {
    let active = true;
    Promise.all([
      reportsAnalyticsApi.shipmentsSummary(appliedFilters),
      reportsAnalyticsApi.codDebt(appliedFilters),
    ])
      .then(([shipments, codDebt]) => {
        if (!active) return;
        setReports({ shipments, codDebt });
        setReportError("");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setReportError(getApiErrorMessage(
          error,
          "Không thể tải báo cáo. Vui lòng thử lại.",
        ));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [appliedFilters]);

  const handleApplyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draftDates.from_date || !draftDates.to_date) {
      setReportError("Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc.");
      return;
    }
    if (draftDates.from_date > draftDates.to_date) {
      setReportError("Ngày bắt đầu không được sau ngày kết thúc.");
      return;
    }

    setReportError("");
    setAppliedFilters({
      ...draftDates,
      ...(draftBranchId !== ALL_FILTER
        ? { branch_id: Number(draftBranchId) }
        : {}),
      ...(draftServiceId !== ALL_FILTER
        ? { service_id: Number(draftServiceId) }
        : {}),
    });
    setLoading(true);
  };

  const handleExportShipments = (format: ReportExportFormat) => {
    if (!reports) return;
    void exportReport(
      toShipmentExportRows(reports.shipments.breakdown),
      `bao-cao-tong-hop-van-don_${appliedFilters.from_date}_${appliedFilters.to_date}`,
      format,
    ).catch((error: unknown) => {
      toast.error(
        error instanceof Error ? error.message : "Không thể xuất báo cáo.",
      );
    });
  };

  const handleExportCodDebt = (format: ReportExportFormat) => {
    if (!reports) return;
    void exportReport(
      toCodExportRows(reports.codDebt.rows),
      `bao-cao-giao-nhan-cong-no-cod_${appliedFilters.from_date}_${appliedFilters.to_date}`,
      format,
    ).catch((error: unknown) => {
      toast.error(
        error instanceof Error ? error.message : "Không thể xuất báo cáo.",
      );
    });
  };

  const shipments = reports?.shipments;
  const codDebt = reports?.codDebt;

  return (
    <main className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">
          Báo cáo & phân tích
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tổng hợp vận đơn, hiệu quả giao nhận và công nợ COD theo phạm vi đã chọn.
        </p>
      </header>

      <Card>
        <CardContent className="p-5">
          <form
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.2fr_1.2fr_auto]"
            onSubmit={handleApplyFilters}
          >
            <div className="space-y-2">
              <Label htmlFor="report-from-date">Từ ngày</Label>
              <Input
                id="report-from-date"
                type="date"
                value={draftDates.from_date}
                max={draftDates.to_date}
                onChange={(event) =>
                  setDraftDates((current) => ({
                    ...current,
                    from_date: event.target.value,
                  }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-to-date">Đến ngày</Label>
              <Input
                id="report-to-date"
                type="date"
                value={draftDates.to_date}
                min={draftDates.from_date}
                onChange={(event) =>
                  setDraftDates((current) => ({
                    ...current,
                    to_date: event.target.value,
                  }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-branch">Chi nhánh</Label>
              <Select value={draftBranchId} onValueChange={setDraftBranchId}>
                <SelectTrigger id="report-branch">
                  <SelectValue placeholder="Tất cả chi nhánh" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>Tất cả chi nhánh</SelectItem>
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={String(branch.id)}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-service">Dịch vụ</Label>
              <Select value={draftServiceId} onValueChange={setDraftServiceId}>
                <SelectTrigger id="report-service">
                  <SelectValue placeholder="Tất cả dịch vụ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_FILTER}>Tất cả dịch vụ</SelectItem>
                  {services.map((service) => (
                    <SelectItem key={service.id} value={String(service.id)}>
                      {service.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full xl:w-auto" disabled={loading}>
                {loading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                )}
                Xem báo cáo
              </Button>
            </div>
          </form>
          {lookupError && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              Không tải được danh mục bộ lọc: {lookupError}
            </p>
          )}
          {reportError && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {reportError}
            </p>
          )}
        </CardContent>
      </Card>

      {loading && !reports ? (
        <div
          className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground"
          role="status"
        >
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          Đang tải báo cáo...
        </div>
      ) : reports ? (
        <>
          <section aria-label="Chỉ số tổng quan" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Tổng vận đơn"
              value={formatNumber(shipments?.total_shipments ?? 0)}
              detail={`${formatNumber(shipments?.delivered_shipments ?? 0)} đơn đã giao thành công`}
              icon={PackageOpen}
            />
            <KpiCard
              label="Tỷ lệ giao thành công"
              value={formatPercent(shipments?.delivery_success_rate ?? 0)}
              detail="Theo khoảng thời gian đã chọn"
              icon={PackageCheck}
            />
            <KpiCard
              label="Tổng COD"
              value={formatCurrency(codDebt?.total_cod ?? 0)}
              detail={`${formatCurrency(codDebt?.collected_cod ?? 0)} đã thu`}
              icon={Wallet}
            />
            <KpiCard
              label="Công nợ COD còn lại"
              value={formatCurrency(codDebt?.outstanding_cod ?? 0)}
              detail="Chưa thu hoặc chưa đối soát"
              icon={Wallet}
            />
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Sản lượng & tỷ lệ giao theo ngày</CardTitle>
              <CardDescription>
                Sản lượng vận đơn và tỷ lệ giao thành công trong khoảng{" "}
                {formatDate(appliedFilters.from_date)} –{" "}
                {formatDate(appliedFilters.to_date)}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SummaryChart rows={shipments?.daily_trend ?? []} />
            </CardContent>
          </Card>

          <Tabs defaultValue="shipments" className="space-y-4">
            <TabsList className="h-auto flex-wrap justify-start">
              <TabsTrigger value="shipments">Tổng hợp vận đơn</TabsTrigger>
              <TabsTrigger value="cod">Giao nhận & công nợ COD</TabsTrigger>
            </TabsList>
            <TabsContent value="shipments">
              <Card>
                <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-lg">
                      Báo cáo tổng hợp vận đơn
                    </CardTitle>
                    <CardDescription>
                      Phân tích theo chi nhánh và dịch vụ.
                    </CardDescription>
                  </div>
                  <ExportButtons
                    onExport={handleExportShipments}
                    canExport={canExport}
                  />
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Chi nhánh</TableHead>
                        <TableHead>Dịch vụ</TableHead>
                        <TableHead className="text-right">Tổng đơn</TableHead>
                        <TableHead className="text-right">Đã giao</TableHead>
                        <TableHead className="text-right">Chưa giao</TableHead>
                        <TableHead className="text-right">Tỷ lệ thành công</TableHead>
                        <TableHead className="text-right">Tổng COD</TableHead>
                        <TableHead className="text-right">COD còn nợ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(shipments?.breakdown ?? []).length ? (
                        shipments?.breakdown.map((row) => (
                          <TableRow key={`${row.branch_id}-${row.service_id}`}>
                            <TableCell className="whitespace-nowrap font-medium">
                              {row.branch_name}
                            </TableCell>
                            <TableCell>{row.service_name}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(row.total_shipments)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(row.delivered_shipments)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatNumber(row.failed_shipments)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatPercent(row.delivery_success_rate)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right tabular-nums">
                              {formatCurrency(row.total_cod)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right tabular-nums">
                              {formatCurrency(row.outstanding_cod)}
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell
                            colSpan={8}
                            className="h-24 text-center text-muted-foreground"
                          >
                            Không có dữ liệu vận đơn phù hợp.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="cod">
              <Card>
                <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-lg">
                      Báo cáo giao nhận & công nợ COD
                    </CardTitle>
                    <CardDescription>
                      Chi tiết vận đơn, COD đã thu và số tiền còn phải đối soát.
                    </CardDescription>
                  </div>
                  <ExportButtons
                    onExport={handleExportCodDebt}
                    canExport={canExport}
                  />
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mã vận đơn</TableHead>
                        <TableHead>Chi nhánh</TableHead>
                        <TableHead>Dịch vụ</TableHead>
                        <TableHead>Người nhận</TableHead>
                        <TableHead className="text-right">COD phải thu</TableHead>
                        <TableHead className="text-right">Đã thu</TableHead>
                        <TableHead className="text-right">Còn nợ</TableHead>
                        <TableHead>Trạng thái</TableHead>
                        <TableHead>Hạn đối soát</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(codDebt?.rows ?? []).length ? (
                        codDebt?.rows.map((row) => (
                          <TableRow key={row.shipment_code}>
                            <TableCell className="whitespace-nowrap font-mono text-xs font-medium">
                              {row.shipment_code}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {row.branch_name}
                            </TableCell>
                            <TableCell>{row.service_name}</TableCell>
                            <TableCell className="whitespace-nowrap">
                              {row.recipient_name}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right tabular-nums">
                              {formatCurrency(row.cod_amount)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right tabular-nums">
                              {formatCurrency(row.collected_cod)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right tabular-nums">
                              {formatCurrency(row.outstanding_cod)}
                            </TableCell>
                            <TableCell>{COD_STATUS_LABELS[row.status]}</TableCell>
                            <TableCell className="whitespace-nowrap">
                              {formatDate(row.due_date)}
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell
                            colSpan={9}
                            className="h-24 text-center text-muted-foreground"
                          >
                            Không có công nợ COD phù hợp.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      ) : null}
    </main>
  );
}
