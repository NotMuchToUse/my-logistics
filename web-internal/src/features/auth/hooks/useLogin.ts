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
    const roles = normalizeRoleCodes(response.data.roles);

    if (roles.length === 0) {
      throw new Error("Tài khoản không có vai trò được phép đăng nhập.");
    }

    setSession({
      user: response.data.user,
      token: response.data.access_token,
      roles,
      permissions: response.data.permissions,
    });
    setScopes(response.data.branch_scopes);
    navigate("/shipment-list", { replace: true });
  }

  return { login };
}
