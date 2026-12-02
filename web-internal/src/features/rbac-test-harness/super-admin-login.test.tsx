import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { MemoryRouter } from "react-router-dom";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { useLogin } from "@/features/auth/hooks/useLogin";

vi.mock("@/features/auth/api/auth.api", () => ({
  loginApi: vi.fn(),
}));

import { loginApi } from "@/features/auth/api/auth.api";

const mockedLoginApi = vi.mocked(loginApi);

function RouterWrapper({ children }: PropsWithChildren) {
  return <MemoryRouter>{children}</MemoryRouter>;
}

describe("super admin login", () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
    useAuthStore.getState().logout();
    useBranchScopeStore.getState().clearScopes();
  });

  it("stores a lowercase super_admin login with missing branch scopes", async () => {
    mockedLoginApi.mockResolvedValue({
      success: true,
      message: "Đăng nhập thành công.",
      data: {
        access_token: "test-token",
        token_type: "Bearer",
        expires_at: "2030-01-01T00:00:00+07:00",
        user: { public_id: "01ARZ3NDEKTSV4RRFFQ69G5FAV", must_change_password: 0 },
        roles: ["super_admin"],
        permissions: ["*"],
      },
      meta: { timestamp: "2030-01-01T00:00:00+07:00" },
    });

    const { result } = renderHook(() => useLogin(), {
      wrapper: RouterWrapper,
    });

    await result.current.login({ identifier: "admin@example.test", password: "pass" });

    await waitFor(() => {
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
    });
    expect(useAuthStore.getState().token).toBe("test-token");
    expect(useAuthStore.getState().roles).toEqual(["system_admin"]);
    expect(useBranchScopeStore.getState().scopes).toEqual([]);
    expect(useBranchScopeStore.getState().activeScope).toBeNull();
  });
});
