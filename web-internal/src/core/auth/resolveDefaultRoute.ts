export interface AuthUserSession {
  role_code?: string;
  role?: string;
  permissions?: string[];
  default_scope?: {
    scope_type: "hq_all" | "branch" | "post_office" | "warehouse";
    branch_id: number | null;
    warehouse_id: number | null;
  };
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
    requiredPermissions: ["finance.cod.collect", "finance.read"],
  },
  {
    path: "/finance-reports",
    roles: ["hq_accountant"],
    requiredPermissions: ["finance.read"],
  },
  {
    path: "/branch-remittance",
    roles: ["hq_accountant", "branch_accountant"],
    requiredPermissions: ["finance.read"],
  },
  {
    path: "/shipment-list",
    roles: ["system_admin", "branch_manager", "dispatcher", "cs_staff"],
    requiredPermissions: ["shipments.read", "orders.read"],
  },
  {
    path: "/warehouse",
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

  const roleCode = user.role_code ?? user.role ?? "";
  const perms = user.permissions ?? [];

  if (roleCode === "branch_accountant") return "/branch-cod-collection";
  if (roleCode === "hq_accountant") return "/finance-reports";

  const matchedByRole = LANDING_ROUTE_PRIORITY.find(
    (rule) =>
      rule.roles.includes(roleCode) &&
      (perms.length === 0 || hasAnyPermission(perms, rule.requiredPermissions))
  );
  if (matchedByRole) return matchedByRole.path;

  const matchedByPerm = LANDING_ROUTE_PRIORITY.find((rule) =>
    hasAnyPermission(perms, rule.requiredPermissions)
  );
  if (matchedByPerm) return matchedByPerm.path;

  return "/shipment-list";
}
