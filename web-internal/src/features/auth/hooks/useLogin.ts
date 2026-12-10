import { resolveDefaultRouteFromStore } from "@/core/auth/resolveDefaultRoute";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { loginApi } from "@/features/auth/api/auth.api";
import { normalizeRoleCodes } from "@/core/auth/rbacAccess";
import type { LoginCredentials } from "@/features/auth/types/auth.types";

export function useLogin() {
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.login);
  const setScopes = useBranchScopeStore((state) => state.setScopes);

  async function login(credentials: LoginCredentials): Promise<void> {
    const response = await loginApi(credentials);
    const data = response.data;
    const roles = normalizeRoleCodes(
      Array.isArray(data.roles) ? data.roles : [],
    );

    if (roles.length === 0) {
      throw new Error("Tài khoản không có vai trò được phép đăng nhập.");
    }

    setSession({
      user: data.user,
      token: data.access_token,
      roles,
      permissions: Array.isArray(data.permissions) ? data.permissions : [],
    });
    setScopes(Array.isArray(data.branch_scopes) ? data.branch_scopes : []);
    navigate(resolveDefaultRouteFromStore(), { replace: true });
  }

  return { login };
}

