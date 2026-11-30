import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DriverGpsMonitorPage } from "../pages/DriverGpsMonitorPage";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { BranchSwitcher } from "@/layouts/components/BranchSwitcher";

const scopes = [
  { scope_type: "branch" as const, branch_id: 3, warehouse_id: null, is_primary: true, branch_name: "Chi nhánh mẫu" },
  { scope_type: "post_office" as const, branch_id: 4, warehouse_id: null, is_primary: false, branch_name: "Bưu cục mẫu" },
];
useAuthStore.setState({ isAuthenticated: true, token: "browser-harness-only", roles: ["system_admin"], permissions: ["*"] });
useBranchScopeStore.setState({ scopes, activeScope: scopes[0], activeBranchId: 3, activeWarehouseId: null });
(window as Window & { switchGpsScope?: (scopeKey: string) => void }).switchGpsScope = useBranchScopeStore.getState().switchScope;

createRoot(document.getElementById("root")!).render(<StrictMode><><div className="border-b p-3"><BranchSwitcher /></div><DriverGpsMonitorPage /></></StrictMode>);
