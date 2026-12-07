import { ROLE_CODES } from "@/features/auth/constants/auth.constants";
import type { RoleCode, UserBranchScope } from "@/types/rbac.types";

export type ScopeAction = "view" | "operate" | "approve";

const ROLE_ALIASES: Record<string, RoleCode> = {
  SUPER_ADMIN: "system_admin",
  super_admin: "system_admin",
  HQ_OPERATOR: "hq_accountant",
};

const SCOPE_PERMISSION_KEYS: Record<
  ScopeAction,
  { camelCase: keyof UserBranchScope; snakeCase: keyof UserBranchScope }
> = {
  view: { camelCase: "canView", snakeCase: "can_view" },
  operate: { camelCase: "canOperate", snakeCase: "can_operate" },
  approve: { camelCase: "canApprove", snakeCase: "can_approve" },
};

export function normalizeRoleCode(value: string): RoleCode | null {
  const alias = Object.hasOwn(ROLE_ALIASES, value)
    ? ROLE_ALIASES[value]
    : undefined;
  if (alias) return alias;
  return ROLE_CODES.find((roleCode) => roleCode === value) ?? null;
}

export function normalizeRoleCodes(values: readonly string[]): RoleCode[] {
  return [...new Set(values.flatMap((value) => {
    const role = normalizeRoleCode(value);
    return role ? [role] : [];
  }))];
}

export function canAccessScopeAction(
  scope: UserBranchScope | null,
  action: ScopeAction,
  roles: readonly RoleCode[],
): boolean {
  if (roles.includes("system_admin")) return true;
  if (!scope) return false;
  if (
    roles.includes("hq_accountant") &&
    scope.scope_type !== "hq_all" &&
    scope.scope_type !== "region_center"
  ) {
    return false;
  }

  const keys = SCOPE_PERMISSION_KEYS[action];
  const camelValue = scope[keys.camelCase];
  const snakeValue = scope[keys.snakeCase];
  const capability = typeof camelValue === "boolean" ? camelValue : snakeValue;

  // Older session contracts omit per-scope capabilities; the API still enforces the scope.
  return typeof capability === "boolean" ? capability : true;
}
