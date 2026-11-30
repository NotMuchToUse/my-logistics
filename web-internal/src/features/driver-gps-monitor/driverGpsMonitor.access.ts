import { isAdminPreviewEnabled } from "@/core/auth/adminPreview";
import type { RoleCode } from "@/types/rbac.types";

export interface DriverGpsMockAccessInput {
  isDevelopment: boolean;
  isMock: boolean;
  isAuthenticated: boolean;
  roles: readonly RoleCode[];
  permissions: readonly string[];
}

export function canAccessDriverGpsMock({
  isDevelopment,
  isMock,
  isAuthenticated,
  roles,
  permissions,
}: DriverGpsMockAccessInput): boolean {
  if (isAdminPreviewEnabled({ isDevelopment, isMock, isAuthenticated, roles })) return true;
  if (!isDevelopment || !isMock || !isAuthenticated) return false;
  return roles.includes("branch_manager") && permissions.includes("reports.read");
}
