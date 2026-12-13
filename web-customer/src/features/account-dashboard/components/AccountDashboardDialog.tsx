import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calculator,
  Check,
  ChevronRight,
  Clock,
  ContactRound,
  Copy,
  History,
  KeyRound,
  LoaderCircle,
  Mail,
  MapPin,
  Package,
  PackageCheck,
  PackagePlus,
  Phone,
  RefreshCw,
  Search,
  Star,
  UserRound,
} from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { formatDateTime } from "@/core/utils/formatters";
import type { AddressBookRecord } from "@/features/address-book/api/address-book.api";
import { useAccountDashboard } from "../hooks/useAccountDashboard";
import { useAccountDashboardStore } from "../stores/useAccountDashboardStore";
import type {
  AccountDashboardTab,
  AccountSubModal,
} from "../types/account-dashboard.types";
import { AccountSecurityTab } from "./AccountSecurityTab";

/* -------------------------------------------------------------------------- */
/* Lazy Sub-Modal Views                                                       */
/* -------------------------------------------------------------------------- */

const PickupCreatePage = lazy(() =>
  import("@/features/pickup-create/pages/PickupCreatePage").then((module) => ({
    default: module.PickupCreatePage,
  })),
);
const AddressBookPage = lazy(() =>
  import("@/features/address-book/pages/AddressBookPage").then((module) => ({
    default: module.AddressBookPage,
  })),
);
const MyShipmentsPage = lazy(() =>
  import("@/features/my-shipments/pages/MyShipmentsPage").then((module) => ({
    default: module.MyShipmentsPage,
  })),
);
const RateCalculatorPage = lazy(() =>
  import("@/features/rate-calculator/pages/RateCalculatorPage").then(
    (module) => ({
      default: module.RateCalculatorPage,
    }),
  ),
);
const TrackingPage = lazy(() =>
  import("@/features/tracking/pages/TrackingPage").then((module) => ({
    default: module.TrackingPage,
  })),
);
const BranchLocatorPage = lazy(() =>
  import("@/features/branch-locator/pages/BranchLocatorPage").then(
    (module) => ({
      default: module.BranchLocatorPage,
    }),
  ),
);

/* -------------------------------------------------------------------------- */
/* Helpers & Constants                                                        */
/* -------------------------------------------------------------------------- */

interface AccountDashboardDialogProps {
  onLogout: () => Promise<void>;
  isLoggingOut: boolean;
}

const ADDRESS_TYPE_LABELS: Record<AddressBookRecord["address_type"], string> = {
  sender: "Địa chỉ gửi",
  receiver: "Địa chỉ nhận",
  both: "Gửi & nhận",
};

const QUICK_ACTIONS = [
  {
    modal: "pickup",
    label: "Tạo yêu cầu gửi hàng",
    description: "Đặt lịch lấy hàng mới ngay trong popup",
    icon: PackagePlus,
  },
  {
    modal: "address-book",
    label: "Sổ địa chỉ",
    description: "Thêm, sửa, xóa địa chỉ giao nhận",
    icon: ContactRound,
  },
  {
    modal: "shipments",
    label: "Lịch sử vận đơn",
    description: "Theo dõi chi tiết và hủy yêu cầu",
    icon: History,
  },
  {
    modal: "rate-calculator",
    label: "Ước tính cước",
    description: "Tính phí theo cân nặng & tuyến đường",
    icon: Calculator,
  },
  {
    modal: "tracking",
    label: "Tra cứu vận đơn",
    description: "Kiểm tra hành trình vận chuyển",
    icon: Search,
  },
  {
    modal: "branches",
    label: "Tìm bưu cục",
    description: "Xem mạng lưới điểm gửi hàng",
    icon: MapPin,
  },
] as const;

const SUB_MODAL_META: Record<
  AccountSubModal,
  { title: string; description: string; refreshOnClose: boolean }
> = {
  pickup: {
    title: "Tạo yêu cầu gửi hàng",
    description: "Hoàn tất thao tác trực tiếp tại đây rồi quay lại Tổng quan.",
    refreshOnClose: true,
  },
  "address-book": {
    title: "Sổ địa chỉ",
    description: "Quản lý danh sách địa chỉ gửi và nhận hàng của bạn.",
    refreshOnClose: true,
  },
  shipments: {
    title: "Lịch sử vận đơn",
    description: "Xem chi tiết và xử lý các yêu cầu gửi hàng đã tạo.",
    refreshOnClose: true,
  },
  "rate-calculator": {
    title: "Ước tính cước vận chuyển",
    description: "Tra cứu cước phí nhanh mà không rời bảng điều khiển.",
    refreshOnClose: false,
  },
  tracking: {
    title: "Tra cứu vận đơn",
    description: "Nhập mã vận đơn để kiểm tra tiến trình giao hàng.",
    refreshOnClose: false,
  },
  branches: {
    title: "Tìm bưu cục VietCargo",
    description: "Xem vị trí và thông tin liên hệ các điểm gửi hàng.",
    refreshOnClose: false,
  },
};

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    return "VC";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function safeFormatDateTime(value: string): string {
  try {
    return formatDateTime(value);
  } catch {
    return value || "Chưa xác định";
  }
}

function formatFullAddress(address: AddressBookRecord): string {
  return [
    address.address_line,
    address.ward_name,
    address.province_name,
  ]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(", ");
}

function getCustomerTypeLabel(customerType?: string): string {
  if (customerType === "corporate_postpaid") {
    return "Doanh nghiệp trả sau";
  }
  return "Khách hàng cá nhân";
}

function SubModalLoading() {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"
    >
      <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
      <span>Đang tải nội dung...</span>
    </div>
  );
}

function SubModalContent({ modal }: { modal: AccountSubModal }) {
  switch (modal) {
    case "pickup":
      return <PickupCreatePage />;
    case "address-book":
      return <AddressBookPage embedded />;
    case "shipments":
      return <MyShipmentsPage />;
    case "rate-calculator":
      return <RateCalculatorPage />;
    case "tracking":
      return <TrackingPage />;
    case "branches":
      return <BranchLocatorPage />;
  }
}

function InfoRow({
  label,
  value,
  copyKey,
  copiedKey,
  onCopy,
}: {
  label: string;
  value: string;
  copyKey?: string;
  copiedKey?: string | null;
  onCopy?: (key: string, text: string) => void;
}) {
  const isCopied = Boolean(copyKey && copiedKey === copyKey);

  return (
    <div className="space-y-1.5 rounded-lg border bg-muted/25 p-4">
      <p className="text-xs font-medium text-muted-foreground sm:text-sm">
        {label}
      </p>
      <div className="flex items-center justify-between gap-2">
        <p className="break-all text-[15px] font-medium text-foreground">
          {value || "Chưa cập nhật"}
        </p>
        {copyKey && onCopy && value && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            aria-label={`Sao chép ${label}`}
            onClick={() => onCopy(copyKey, value)}
          >
            {isCopied ? (
              <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy
                className="h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Full-featured popup dashboard that opens nested action dialogs instead of
 * redirecting to standalone customer dashboard pages.
 */
export function AccountDashboardDialog({
  onLogout,
  isLoggingOut,
}: AccountDashboardDialogProps) {
  const isOpen = useAccountDashboardStore((state) => state.isOpen);
  const activeTab = useAccountDashboardStore((state) => state.activeTab);
  const activeSubModal = useAccountDashboardStore(
    (state) => state.activeSubModal,
  );
  const setOpen = useAccountDashboardStore((state) => state.setOpen);
  const setActiveTab = useAccountDashboardStore((state) => state.setActiveTab);
  const openSubModal = useAccountDashboardStore((state) => state.openSubModal);
  const closeSubModal = useAccountDashboardStore(
    (state) => state.closeSubModal,
  );

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const dashboard = useAccountDashboard(isOpen);
  const { stats, customer, me, storeUser } = dashboard;

  useEffect(() => {
    if (activeSubModal !== "branches") {
      return;
    }

    const timer = window.setTimeout(() => {
      window.dispatchEvent(new Event("resize"));
    }, 200);

    return () => window.clearTimeout(timer);
  }, [activeSubModal]);

  function handleSubModalOpenChange(nextOpen: boolean): void {
    if (nextOpen) {
      return;
    }

    const shouldRefresh =
      activeSubModal !== null && SUB_MODAL_META[activeSubModal].refreshOnClose;
    closeSubModal();
    if (shouldRefresh) {
      void dashboard.refresh();
    }
  }

  async function handleCopy(key: string, text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success("Đã sao chép vào clipboard.");
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      toast.error("Không thể sao chép. Vui lòng thử lại.");
    }
  }

  const subMeta = activeSubModal ? SUB_MODAL_META[activeSubModal] : null;

  return (
    <>
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[92vh] w-[96vw] max-w-[1180px] flex-col gap-0 overflow-hidden p-0">
          {/* Header Banner */}
          <DialogHeader className="shrink-0 space-y-0 border-b bg-muted/30 px-6 py-5 pr-16 text-left sm:px-7 sm:py-5 sm:pr-20">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-bold text-primary">
                  {getInitials(dashboard.resolvedName)}
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <DialogTitle className="truncate text-xl sm:text-2xl">
                      {dashboard.resolvedName}
                    </DialogTitle>
                    <Badge
                      variant="outline"
                      className="border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
                    >
                      Đang hoạt động
                    </Badge>
                    {customer?.customer_code && (
                      <Badge
                        variant="secondary"
                        className="px-2.5 py-0.5 font-mono text-xs"
                      >
                        {customer.customer_code}
                      </Badge>
                    )}
                  </div>
                  <DialogDescription className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                    {dashboard.resolvedEmail && (
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {dashboard.resolvedEmail}
                        </span>
                      </span>
                    )}
                    {dashboard.resolvedPhoneMasked && (
                      <span className="inline-flex items-center gap-1.5">
                        <Phone
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{dashboard.resolvedPhoneMasked}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <Building2
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{getCustomerTypeLabel(customer?.customer_type)}</span>
                    </span>
                  </DialogDescription>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="default"
                className="w-fit shrink-0"
                disabled={dashboard.isLoading}
                onClick={() => void dashboard.refresh()}
              >
                <RefreshCw
                  className={`h-4 w-4 ${dashboard.isLoading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Làm mới
              </Button>
            </div>
          </DialogHeader>

          {/* Scrollable Body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-7 sm:py-6">
            {dashboard.errorWarnings.length > 0 && (
              <div
                className="mb-5 space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
                role="alert"
              >
                <div className="flex items-center gap-2 font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Một số dữ liệu chưa tải được đầy đủ</span>
                </div>
                <ul className="list-disc space-y-0.5 pl-6 text-sm">
                  {dashboard.errorWarnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}

            {dashboard.mustChangePassword && activeTab !== "security" && (
              <div className="mb-5 flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Tài khoản cần được đổi mật khẩu để bảo đảm an toàn.
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-fit border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                  onClick={() => setActiveTab("security")}
                >
                  Đổi mật khẩu ngay
                </Button>
              </div>
            )}

            <Tabs
              value={activeTab}
              onValueChange={(value) =>
                setActiveTab(value as AccountDashboardTab)
              }
              className="space-y-5"
            >
              <TabsList className="grid h-auto w-full grid-cols-2 gap-1.5 p-1 sm:grid-cols-4">
                <TabsTrigger
                  value="overview"
                  className="gap-2 py-2.5 text-sm font-medium"
                >
                  <Package className="h-4 w-4" aria-hidden="true" />
                  Tổng quan
                </TabsTrigger>
                <TabsTrigger
                  value="profile"
                  className="gap-2 py-2.5 text-sm font-medium"
                >
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  Thông tin TK
                </TabsTrigger>
                <TabsTrigger
                  value="activity"
                  className="gap-2 py-2.5 text-sm font-medium"
                >
                  <History className="h-4 w-4" aria-hidden="true" />
                  Yêu cầu & Địa chỉ
                </TabsTrigger>
                <TabsTrigger
                  value="security"
                  className="gap-2 py-2.5 text-sm font-medium"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  Bảo mật
                </TabsTrigger>
              </TabsList>

              {/* Tab 1: Overview */}
              <TabsContent value="overview" className="space-y-6">
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <Card>
                    <CardContent className="p-5">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="text-sm font-medium">Tổng yêu cầu</span>
                        <Package className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="mt-3 text-3xl font-bold tracking-tight">
                        {dashboard.isLoading && stats.totalRequests === 0 ? (
                          <LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" />
                        ) : (
                          stats.totalRequests
                        )}
                      </p>
                      <p className="mt-1.5 text-xs text-muted-foreground sm:text-sm">
                        {stats.issueCount > 0
                          ? `${stats.issueCount} đã hủy / thất bại`
                          : "Yêu cầu lấy hàng đã tạo"}
                      </p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-5">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="text-sm font-medium">Đang xử lý</span>
                        <Clock
                          className="h-5 w-5 text-blue-600"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-3 text-3xl font-bold tracking-tight text-blue-700">
                        {stats.inProgressCount}
                      </p>
                      <p className="mt-1.5 text-xs text-muted-foreground sm:text-sm">
                        Chờ lấy / đã phân công
                      </p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-5">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="text-sm font-medium">Đã lấy hàng</span>
                        <PackageCheck
                          className="h-5 w-5 text-emerald-600"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-3 text-3xl font-bold tracking-tight text-emerald-700">
                        {stats.completedCount}
                      </p>
                      <p className="mt-1.5 text-xs text-muted-foreground sm:text-sm">
                        Hoàn tất bước lấy hàng
                      </p>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-5">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="text-sm font-medium">
                          Địa chỉ đã lưu
                        </span>
                        <ContactRound className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="mt-3 text-3xl font-bold tracking-tight">
                        {stats.addressCount}
                      </p>
                      <p className="mt-1.5 text-xs text-muted-foreground sm:text-sm">
                        {stats.defaultAddress
                          ? "Đã đặt địa chỉ mặc định"
                          : "Chưa đặt mặc định"}
                      </p>
                    </CardContent>
                  </Card>
                </div>

                <div className="space-y-3">
                  <h3 className="text-base font-semibold text-foreground">
                    Lối tắt nhanh
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {QUICK_ACTIONS.map(
                      ({ modal, label, description, icon: Icon }) => (
                        <button
                          key={modal}
                          type="button"
                          onClick={() => openSubModal(modal)}
                          className="flex items-start gap-3.5 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/40 hover:bg-accent/50"
                        >
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-[15px] font-semibold text-foreground">
                              {label}
                            </p>
                            <p className="text-xs leading-snug text-muted-foreground sm:text-sm">
                              {description}
                            </p>
                          </div>
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                  <Card className="lg:col-span-2">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                      <div>
                        <CardTitle className="text-lg">
                          Yêu cầu gần đây
                        </CardTitle>
                        <CardDescription className="text-sm">
                          Tối đa 5 yêu cầu mới nhất của tài khoản.
                        </CardDescription>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-sm"
                        onClick={() => openSubModal("shipments")}
                      >
                        Xem tất cả
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </CardHeader>
                    <CardContent>
                      {dashboard.isLoading &&
                      dashboard.pickupRequests.length === 0 ? (
                        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                          <LoaderCircle
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                          Đang tải yêu cầu...
                        </div>
                      ) : dashboard.pickupRequests.length === 0 ? (
                        <div className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                          Bạn chưa có yêu cầu gửi hàng nào.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                                <th className="pb-2.5 pr-3 font-medium">
                                  Mã yêu cầu
                                </th>
                                <th className="pb-2.5 pr-3 font-medium">
                                  Trạng thái
                                </th>
                                <th className="pb-2.5 font-medium">
                                  Thời gian tạo
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y">
                              {dashboard.pickupRequests
                                .slice(0, 5)
                                .map((item) => (
                                  <tr key={item.public_id}>
                                    <td className="py-3 pr-3">
                                      <p className="font-mono text-sm font-medium text-foreground">
                                        {item.request_code}
                                      </p>
                                      {item.tracking_code && (
                                        <p className="text-xs text-muted-foreground">
                                          Vận đơn: {item.tracking_code}
                                        </p>
                                      )}
                                    </td>
                                    <td className="py-3 pr-3">
                                      <StatusBadge status={item.status} />
                                    </td>
                                    <td className="whitespace-nowrap py-3 text-sm text-muted-foreground">
                                      {safeFormatDateTime(item.created_at)}
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-lg">
                        Địa chỉ mặc định
                      </CardTitle>
                      <CardDescription className="text-sm">
                        Ưu tiên dùng khi tạo đơn nhanh.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {stats.defaultAddress ? (
                        <div className="space-y-2 rounded-lg border bg-muted/25 p-4 text-sm">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-foreground">
                              {stats.defaultAddress.label ||
                                stats.defaultAddress.contact_name}
                            </span>
                            <Badge variant="secondary" className="gap-1 text-xs">
                              <Star className="h-3 w-3" aria-hidden="true" />
                              Mặc định
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {stats.defaultAddress.contact_name} ·{" "}
                            {stats.defaultAddress.phone_masked}
                          </p>
                          <p className="text-sm leading-relaxed text-foreground/90">
                            {formatFullAddress(stats.defaultAddress)}
                          </p>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                          Chưa có địa chỉ mặc định nào được lưu.
                        </div>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="default"
                        className="w-full"
                        onClick={() => openSubModal("address-book")}
                      >
                        <ContactRound className="h-4 w-4" aria-hidden="true" />
                        Mở sổ địa chỉ
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>

              {/* Tab 2: Account Profile */}
              <TabsContent value="profile" className="space-y-5">
                <Card>
                  <CardHeader className="pb-4">
                    <CardTitle className="text-lg">Hồ sơ người dùng</CardTitle>
                    <CardDescription className="text-sm">
                      Dữ liệu xác thực đồng bộ trực tiếp từ hệ thống VietCargo.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <InfoRow label="Họ và tên" value={dashboard.resolvedName} />
                    <InfoRow label="Email" value={dashboard.resolvedEmail} />
                    <InfoRow
                      label="Số điện thoại (đã che)"
                      value={dashboard.resolvedPhoneMasked}
                    />
                    <InfoRow
                      label="Loại khách hàng"
                      value={getCustomerTypeLabel(customer?.customer_type)}
                    />
                    <InfoRow
                      label="Mã khách hàng"
                      value={customer?.customer_code ?? ""}
                      copyKey="customer_code"
                      copiedKey={copiedKey}
                      onCopy={(key, text) => void handleCopy(key, text)}
                    />
                    <InfoRow
                      label="Vai trò tài khoản"
                      value={
                        me?.roles.length
                          ? me.roles.join(", ")
                          : (me?.user.user_type ?? storeUser?.user_type ?? "")
                      }
                    />
                    <InfoRow
                      label="Mã định danh tài khoản"
                      value={me?.user.public_id ?? storeUser?.public_id ?? ""}
                      copyKey="user_public_id"
                      copiedKey={copiedKey}
                      onCopy={(key, text) => void handleCopy(key, text)}
                    />
                    <InfoRow
                      label="Mã định danh khách hàng"
                      value={customer?.public_id ?? ""}
                      copyKey="customer_public_id"
                      copiedKey={copiedKey}
                      onCopy={(key, text) => void handleCopy(key, text)}
                    />
                    {me?.user.employee_code && (
                      <InfoRow
                        label="Mã nhân viên"
                        value={me.user.employee_code}
                      />
                    )}
                    {me?.branch_scopes.length ? (
                      <InfoRow
                        label="Phạm vi chi nhánh"
                        value={me.branch_scopes.join(", ")}
                      />
                    ) : null}
                  </CardContent>
                </Card>

                {(customer?.company_name || customer?.tax_code) && (
                  <Card>
                    <CardHeader className="pb-4">
                      <CardTitle className="text-lg">
                        Thông tin doanh nghiệp
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <InfoRow
                        label="Tên công ty"
                        value={customer.company_name ?? ""}
                      />
                      <InfoRow
                        label="Mã số thuế"
                        value={customer.tax_code ?? ""}
                        copyKey="tax_code"
                        copiedKey={copiedKey}
                        onCopy={(key, text) => void handleCopy(key, text)}
                      />
                    </CardContent>
                  </Card>
                )}

                <div className="rounded-lg border bg-muted/30 px-4 py-3.5 text-sm text-muted-foreground">
                  Lưu ý: Hiện hệ thống chưa mở chức năng tự sửa thông tin định
                  danh (họ tên, email, số điện thoại) trực tiếp từ giao diện
                  khách hàng. Vui lòng liên hệ bộ phận hỗ trợ VietCargo nếu cần
                  cập nhật hồ sơ.
                </div>
              </TabsContent>

              {/* Tab 3: Activity & Addresses */}
              <TabsContent value="activity" className="space-y-5">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                    <div>
                      <CardTitle className="text-lg">
                        Yêu cầu lấy hàng ({dashboard.pickupRequests.length})
                      </CardTitle>
                      <CardDescription className="text-sm">
                        Hiển thị tối đa 10 yêu cầu gần nhất.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-sm"
                      onClick={() => openSubModal("shipments")}
                    >
                      Quản lý đầy đủ
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {dashboard.pickupRequests.length === 0 ? (
                      <p className="py-8 text-center text-sm text-muted-foreground">
                        Chưa có yêu cầu lấy hàng nào.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {dashboard.pickupRequests.slice(0, 10).map((item) => (
                          <div
                            key={item.public_id}
                            className="flex flex-col gap-2 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-semibold text-foreground">
                                  {item.request_code}
                                </span>
                                <StatusBadge status={item.status} />
                              </div>
                              {item.pickup_address && (
                                <p className="truncate text-sm text-muted-foreground">
                                  {item.pickup_address}
                                </p>
                              )}
                            </div>
                            <span className="shrink-0 text-sm text-muted-foreground">
                              {safeFormatDateTime(item.created_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
                    <div>
                      <CardTitle className="text-lg">
                        Sổ địa chỉ ({dashboard.addresses.length})
                      </CardTitle>
                      <CardDescription className="text-sm">
                        Hiển thị tối đa 6 địa chỉ đã lưu.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-sm"
                      onClick={() => openSubModal("address-book")}
                    >
                      Quản lý đầy đủ
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </CardHeader>
                  <CardContent>
                    {dashboard.addresses.length === 0 ? (
                      <p className="py-8 text-center text-sm text-muted-foreground">
                        Chưa có địa chỉ nào trong sổ địa chỉ.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                        {dashboard.addresses.slice(0, 6).map((address) => (
                          <div
                            key={address.public_id}
                            className="space-y-1.5 rounded-lg border p-4 text-sm"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-foreground">
                                {address.label || address.contact_name}
                              </span>
                              <Badge variant="outline" className="text-xs">
                                {ADDRESS_TYPE_LABELS[address.address_type]}
                              </Badge>
                              {address.is_default && (
                                <Badge
                                  variant="secondary"
                                  className="gap-1 text-xs"
                                >
                                  <Star className="h-3 w-3" aria-hidden="true" />
                                  Mặc định
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {address.contact_name} · {address.phone_masked}
                            </p>
                            <p className="text-sm leading-relaxed text-foreground/90">
                              {formatFullAddress(address)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Tab 4: Security */}
              <TabsContent value="security">
                <AccountSecurityTab
                  mustChangePassword={dashboard.mustChangePassword}
                  isLoggingOut={isLoggingOut}
                  onPasswordChanged={() => void dashboard.refresh()}
                  onLogout={onLogout}
                />
              </TabsContent>
            </Tabs>
          </div>
        </DialogContent>
      </Dialog>

      {/* Nested Action Popup */}
      <Dialog
        open={activeSubModal !== null}
        onOpenChange={handleSubModalOpenChange}
      >
        <DialogContent className="flex max-h-[90vh] w-[94vw] max-w-[1060px] flex-col gap-0 overflow-hidden p-0">
          {subMeta && (
            <DialogHeader className="shrink-0 space-y-0 border-b bg-muted/30 px-6 py-4 pr-16 text-left">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <DialogTitle className="text-lg sm:text-xl">
                    {subMeta.title}
                  </DialogTitle>
                  <DialogDescription className="text-sm">
                    {subMeta.description}
                  </DialogDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-fit shrink-0"
                  onClick={() => handleSubModalOpenChange(false)}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Quay lại Tổng quan
                </Button>
              </div>
            </DialogHeader>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {activeSubModal && (
              <Suspense fallback={<SubModalLoading />}>
                <SubModalContent modal={activeSubModal} />
              </Suspense>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
