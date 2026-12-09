import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { isAdminPreviewEnabled } from "@/core/auth/adminPreview";
import { normalizeRoleCodes } from "@/core/auth/rbacAccess";
import type { InternalUser, RoleCode, UserBranchScope } from "@/types/rbac.types";

export interface AuthSession {
  user: InternalUser;
  token: string;
  roles: RoleCode[];
  permissions: string[];
}

export interface AuthState {
  user: InternalUser | null;
  token: string | null;
  roles: RoleCode[];
  permissions: string[];
  isAuthenticated: boolean;
  isAdminPreview: () => boolean;
  hasRole: (role: RoleCode) => boolean;
  hasPermission: (code: string) => boolean;
  login: (session: AuthSession) => void;
  updateProfile: (
    user: InternalUser,
    roles: RoleCode[],
    permissions: string[],
    branchScopes: UserBranchScope[],
  ) => void;
  logout: () => void;
  clearMustChangePassword: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      roles: [],
      permissions: [],
      isAuthenticated: false,
      isAdminPreview: () => {
        const { isAuthenticated, roles } = get();
        return isAdminPreviewEnabled({
          isDevelopment: import.meta.env.DEV,
          isMock: import.meta.env.VITE_USE_MOCK === "true",
          isAuthenticated,
          roles,
        });
      },
      hasRole: (role) =>
        get().isAdminPreview() ||
        normalizeRoleCodes(get().roles).includes(role),
      hasPermission: (code) => {
        if (get().isAdminPreview()) return true;
        if (normalizeRoleCodes(get().roles).includes("system_admin")) return true;
        const permissions = get().permissions;
        return permissions.includes("*") || permissions.includes(code);
      },
      login: ({ user, token, roles, permissions }) =>
        set({
          user,
          token,
          roles: normalizeRoleCodes(roles),
          permissions,
          isAuthenticated: true,
        }),
      updateProfile: (user, roles, permissions, branchScopes) => {
        set({
          user,
          roles: normalizeRoleCodes(roles),
          permissions,
        });
        useBranchScopeStore.getState().setScopes(branchScopes);
      },
      logout: () => {
        set({
          user: null,
          token: null,
          roles: [],
          permissions: [],
          isAuthenticated: false,
        });
        useBranchScopeStore.getState().clearScopes();
      },
      clearMustChangePassword: () => {
        const user = get().user;

        if (user) {
          set({
            user: {
              ...user,
              must_change_password: 0,
            },
          });
        }
      },
    }),
    {
      name: "Vietcargo-internal-auth",
    },
  ),
);
