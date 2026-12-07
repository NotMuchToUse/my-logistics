import type { ReactNode } from "react";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import type { RoleCode } from "@/types/rbac.types";
import {
  canAccessScopeAction,
  type ScopeAction,
} from "@/core/auth/rbacAccess";

export interface ScopePermissionGuardProps {
  children: ReactNode;
  permission?: string;
  roles?: readonly RoleCode[];
  action?: ScopeAction;
}

export function ScopePermissionGuard({
  children,
  permission,
  roles: requiredRoles,
  action = "view",
}: ScopePermissionGuardProps) {
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const hasRole = useAuthStore((state) => state.hasRole);
  const roles = useAuthStore((state) => state.roles);
  const activeScope = useBranchScopeStore((state) => state.activeScope);
  const allowedByPermission = !permission || hasPermission(permission);
  const allowedByRole =
    !requiredRoles || requiredRoles.some((role) => hasRole(role));
  const allowedByScope = canAccessScopeAction(activeScope, action, roles);

  if (allowedByPermission && allowedByRole && allowedByScope) {
    return children;
  }

  return (
    <section className="space-y-2 py-10 text-center" role="alert">
      <h1 className="text-xl font-semibold">Không đủ quyền truy cập</h1>
      <p className="text-sm text-muted-foreground">
        Tài khoản không có quyền hoặc phạm vi chi nhánh/kho phù hợp.
      </p>
    </section>
  );
}
