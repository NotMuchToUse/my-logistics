import {
  Activity,
  Banknote,
  Boxes,
  Building2,
  ClipboardList,
  FileBarChart,
  FileCheck2,
  FileClock,
  FileInput,
  FileOutput,
  FileText,
  Gauge,
  MapPinned,
  Package,
  PackageCheck,
  PackagePlus,
  PackageSearch,
  Printer,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserCog,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import {
  canAccessScopeAction,
  type ScopeAction,
} from "@/core/auth/rbacAccess";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
interface MenuItem {
  to: string;
  label: string;
  icon: LucideIcon;
  anyPermissions: readonly string[];
  roles?: readonly string[];
  alwaysVisible?: boolean;
  scopeAction?: ScopeAction;
}
interface MenuGroup {
  title: string;
  items: MenuItem[];
}
const ADMIN_ROLES = ["system_admin", "system_dev"] as const;
const menuGroups: MenuGroup[] = [
  {
    title: "Mạng lưới & người dùng",
    items: [
      {
        to: "/network-org",
        label: "Mạng lưới chi nhánh",
        icon: Building2,
        anyPermissions: ["network.read"],
        roles: [...ADMIN_ROLES, "branch_manager"],
      },
      {
        to: "/user-management",
        label: "Người dùng & phân quyền",
        icon: Users,
        anyPermissions: ["users.read"],
        roles: [...ADMIN_ROLES, "branch_manager"],
        scopeAction: "view",
      },
    ],
  },
  {
    title: "Danh mục & cấu hình",
    items: [
      {
        to: "/pricing-catalog",
        label: "Danh mục & bảng giá",
        icon: Banknote,
        anyPermissions: ["pricing.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "branch_accountant", "hq_accountant"],
      },
      {
        to: "/ops-config",
        label: "Cấu hình vận hành",
        icon: Settings,
        anyPermissions: ["ops.read", "system.settings.read", "system.manage_settings"],
        roles: [...ADMIN_ROLES],
      },
    ],
  },
  {
    title: "Điều phối lấy hàng",
    items: [
      {
        to: "/pickup-dispatch",
        label: "Điều phối lấy hàng",
        icon: Truck,
        anyPermissions: ["pickup.read", "pickup.read_assigned", "pickup.assign"],
        roles: [...ADMIN_ROLES, "branch_manager", "coordinator"],
      },
    ],
  },
  {
    title: "Vận đơn",
    items: [
      {
        to: "/shipment-create",
        label: "Tạo vận đơn",
        icon: PackagePlus,
        anyPermissions: ["shipments.create", "shipment.create"],
        roles: [...ADMIN_ROLES, "branch_manager", "branch_accountant", "hq_accountant", "coordinator", "receptionist"],
      },
      {
        to: "/shipment-list",
        label: "Danh sách vận đơn",
        icon: PackageSearch,
        anyPermissions: ["shipments.read", "shipment.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "coordinator", "branch_accountant", "hq_accountant", "receptionist", "warehouse_staff"],
      },
      {
        to: "/shipment-detail",
        label: "Chi tiết vận đơn",
        icon: PackageCheck,
        anyPermissions: ["shipments.read", "shipment.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "coordinator", "branch_accountant", "hq_accountant", "receptionist", "warehouse_staff"],
        scopeAction: "view",
      },
      {
        to: "/shipment-bulk-import",
        label: "Nhập vận đơn hàng loạt",
        icon: FileInput,
        anyPermissions: ["shipments.create", "shipment.create"],
        roles: [...ADMIN_ROLES, "branch_manager", "coordinator"],
        scopeAction: "operate",
      },
      {
        to: "/shipment-exceptions",
        label: "Đơn chờ xử lý",
        icon: ShieldAlert,
        anyPermissions: ["shipments.read", "shipment.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "coordinator"],
      },
      {
        to: "/shipment-incidents",
        label: "Sự cố vận đơn",
        icon: Activity,
        anyPermissions: ["shipments.read", "shipment.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "coordinator"],
      },
      {
        to: "/branch-approvals",
        label: "Phê duyệt chi nhánh",
        icon: ShieldCheck,
        anyPermissions: ["shipments.read", "shipment.read"],
        roles: [...ADMIN_ROLES, "branch_manager"],
        scopeAction: "view",
      },
      {
        to: "/waybill-print",
        label: "Phiếu gửi & in ấn",
        icon: Printer,
        anyPermissions: ["shipments.print", "shipment.print", "shipments.read", "shipment.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "coordinator", "branch_accountant", "hq_accountant", "receptionist", "warehouse_staff"],
      },
    ],
  },
  {
    title: "Kho vận",
    items: [
      {
        to: "/warehouse-inbound",
        label: "Nhập kho",
        icon: FileInput,
        anyPermissions: ["warehouse.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "warehouse_staff"],
      },
      {
        to: "/warehouse-bags",
        label: "Túi hàng & niêm phong",
        icon: Boxes,
        anyPermissions: ["warehouse.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "warehouse_staff"],
      },
      {
        to: "/warehouse-outbound-linehaul",
        label: "Xuất kho trung chuyển",
        icon: FileOutput,
        anyPermissions: ["warehouse.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "warehouse_staff"],
      },
      {
        to: "/warehouse-outbound-delivery",
        label: "Xuất kho giao hàng",
        icon: Package,
        anyPermissions: ["warehouse.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "warehouse_staff"],
      },
      {
        to: "/warehouse-history",
        label: "Lịch sử kho",
        icon: FileClock,
        anyPermissions: ["warehouse.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "warehouse_staff"],
      },
      {
        to: "/warehouse-audit",
        label: "Kiểm kê kho",
        icon: ClipboardList,
        anyPermissions: ["warehouse.audit", "warehouse.inventory", "warehouse.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "warehouse_staff"],
        scopeAction: "view",
      },
    ],
  },
  {
    title: "Tài chính",
    items: [
      {
        to: "/branch-cod-collection",
        label: "Thu COD tại bưu cục",
        icon: Banknote,
        anyPermissions: ["finance.collect", "finance.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "branch_accountant"],
      },
      {
        to: "/branch-remittance",
        label: "Nộp tiền về trung tâm",
        icon: FileCheck2,
        anyPermissions: ["finance.remit", "finance.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "branch_accountant", "hq_accountant"],
      },
      {
        to: "/hq-finance",
        label: "Tài chính trung tâm",
        icon: Gauge,
        anyPermissions: ["finance.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "hq_accountant"],
        scopeAction: "view",
      },
      {
        to: "/compensations",
        label: "Hồ sơ đền bù",
        icon: FileText,
        anyPermissions: ["compensation.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "branch_accountant", "hq_accountant", "coordinator"],
      },
    ],
  },
  {
    title: "Báo cáo & hệ thống",
    items: [
      {
        to: "/auth",
        label: "Tài khoản & xác thực",
        icon: UserCog,
        anyPermissions: [],
        alwaysVisible: true,
      },
      {
        to: "/driver-gps-monitor",
        label: "Giám sát GPS tài xế",
        icon: MapPinned,
        anyPermissions: ["monitoring.read"],
        roles: [...ADMIN_ROLES, "branch_manager"],
        scopeAction: "view",
      },
      {
        to: "/reports-analytics",
        label: "Báo cáo & phân tích",
        icon: FileBarChart,
        anyPermissions: ["reports.read"],
        roles: [...ADMIN_ROLES, "branch_manager", "branch_accountant", "hq_accountant"],
        scopeAction: "view",
      },
      {
        to: "/system-logs-settings",
        label: "Nhật ký và cấu hình hệ thống",
        icon: Workflow,
        anyPermissions: ["system.read", "system.read_errors", "system.settings.read"],
        roles: [...ADMIN_ROLES],
      },
    ],
  },
];
export interface DynamicSidebarProps {
  onNavigate?: () => void;
}
export function DynamicSidebar({ onNavigate }: DynamicSidebarProps) {
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const roles = useAuthStore((state) => state.roles);
  const activeScope = useBranchScopeStore((state) => state.activeScope);
  const isPrivilegedAdmin =
    hasPermission("*") ||
    roles.includes("system_admin") ||
    roles.includes("system_dev");
  const canAny = (codes: readonly string[]) =>
    isPrivilegedAdmin || codes.some((code) => hasPermission(code));
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="flex h-16 shrink-0 items-center border-b px-5">
        <div className="flex items-center gap-2 font-semibold tracking-tight">
          <PackageCheck className="h-5 w-5" aria-hidden="true" />
          <span>Vietcargo Logistics</span>
        </div>
      </div>
      <nav
        aria-label="Phân hệ vận hành"
        className="space-y-5 px-3 py-5"
      >
        {menuGroups.map((group) => {
          const visibleItems = group.items.filter(
            (item) =>
              (item.alwaysVisible ||
                isPrivilegedAdmin ||
                (item.roles !== undefined &&
                  item.roles.some((role) => (roles as readonly string[]).includes(role)))) &&
              (item.alwaysVisible || canAny(item.anyPermissions)) &&
              (!item.scopeAction ||
                canAccessScopeAction(activeScope, item.scopeAction, roles)),
          );
          if (visibleItems.length === 0) {
            return null;
          }
          return (
            <section key={group.title} className="space-y-1">
              <h2 className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group.title}
              </h2>
              {visibleItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-secondary text-secondary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </section>
          );
        })}
      </nav>
    </div>
  );
}
