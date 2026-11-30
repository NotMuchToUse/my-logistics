import type { RoleCode } from "@/types/rbac.types";

export interface AdminPreviewInput {
  isDevelopment: boolean;
  isMock: boolean;
  isAuthenticated: boolean;
  roles: readonly RoleCode[];
}

export function isAdminPreviewEnabled({
  isDevelopment,
  isMock,
  isAuthenticated,
  roles,
}: AdminPreviewInput): boolean {
  return (
    isDevelopment &&
    isMock &&
    isAuthenticated &&
    roles.includes("system_admin")
  );
}
