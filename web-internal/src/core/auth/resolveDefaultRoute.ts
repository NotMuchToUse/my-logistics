import { createElement } from "react";
import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/core/stores/useAuthStore";
export interface AuthUserSession {
  role_code?: string;
  role?: string;
  roles?: string[];
  permissions?: string[];
}
interface RouteRule {
  path: string;
  roles: string[];
  requiredPermissions: string[];
}
const LANDING_ROUTE_PRIORITY: RouteRule[] = [
  {
    path: "/branch-cod-collection",
    roles: ["branch_accountant"],
    requiredPermissions: ["finance.collect", "finance.cod.collect", "finance.read"],
  },
  {
    path: "/hq-finance",
    roles: ["hq_accountant"],
    requiredPermissions: ["finance.read"],
  },
  {
    path: "/branch-remittance",
    roles: ["hq_accountant", "branch_accountant"],
    requiredPermissions: ["finance.remit", "finance.read"],
  },
  {
    path: "/shipment-list",
    roles: ["system_admin", "board_director", "branch_manager", "coordinator", "dispatcher", "cs_staff"],
    requiredPermissions: ["shipments.read", "orders.read"],
  },
  {
    path: "/warehouse-inbound",
    roles: ["warehouse_staff"],
    requiredPermissions: ["warehouse.read"],
  },
];
export function hasAnyPermission(userPerms: string[] | undefined, required: string[]): boolean {
  if (!userPerms || userPerms.length === 0) return false;
  if (userPerms.includes("*")) return true;
  return required.some((perm) => userPerms.includes(perm));
}
export function resolveDefaultRoute(user: AuthUserSession | null | undefined): string {
  if (!user) return "/login";
  const roleList = [
    ...(user.roles ?? []),
    ...(user.role_code ? [user.role_code] : []),
    ...(user.role ? [user.role] : []),
  ];
  const perms = user.permissions ?? [];
  if (roleList.includes("branch_accountant")) return "/branch-cod-collection";
  if (roleList.includes("hq_accountant")) return "/hq-finance";
  const matchedByRole = LANDING_ROUTE_PRIORITY.find(
    (rule) =>
      rule.roles.some((r) => roleList.includes(r)) &&
      (perms.length === 0 || hasAnyPermission(perms, rule.requiredPermissions))
  );
  if (matchedByRole) return matchedByRole.path;
  const matchedByPerm = LANDING_ROUTE_PRIORITY.find((rule) =>
    hasAnyPermission(perms, rule.requiredPermissions)
  );
  if (matchedByPerm) return matchedByPerm.path;
  return "/auth";
}
export function resolveDefaultRouteFromStore(): string {
  const auth = useAuthStore.getState();
  if (!auth.isAuthenticated) return "/login";
  return resolveDefaultRoute({
    roles: auth.roles,
    permissions: auth.permissions,
  });
}
export function DefaultLandingRedirect() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const roles = useAuthStore((s) => s.roles);
  const permissions = useAuthStore((s) => s.permissions);
  const target = !isAuthenticated
    ? "/login"
    : resolveDefaultRoute({ roles, permissions });
  return createElement(Navigate, { to: target, replace: true });
}
