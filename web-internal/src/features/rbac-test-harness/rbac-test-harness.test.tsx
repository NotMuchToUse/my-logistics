import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  getApiErrorMessage,
  isApiClientNetworkError,
  normalizeApiError,
} from "@/core/api/apiError";
import {
  canAccessScopeAction,
  normalizeRoleCodes,
} from "@/core/auth/rbacAccess";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import { DynamicSidebar } from "@/layouts/components/DynamicSidebar";
import { ROLE_CODES } from "@/features/auth/constants/auth.constants";
import type { UserBranchScope } from "@/types/rbac.types";

const branchScope: UserBranchScope = {
  scope_type: "branch",
  branch_id: 7,
  warehouse_id: null,
  can_view: true,
  can_operate: true,
  can_approve: true,
};

function renderSidebar() {
  return render(
    <MemoryRouter>
      <DynamicSidebar />
    </MemoryRouter>,
  );
}

describe("RBAC integration harness", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    useAuthStore.setState({
      user: null,
      token: null,
      roles: [],
      permissions: [],
      isAuthenticated: false,
    });
    useBranchScopeStore.setState({
      scopes: [],
      activeScope: null,
      activeBranchId: null,
      activeWarehouseId: null,
    });
  });

  it("recognizes the canonical set of thirteen roles and the requested aliases", () => {
    expect(ROLE_CODES).toHaveLength(13);
    expect(normalizeRoleCodes(ROLE_CODES)).toEqual([...ROLE_CODES]);
    expect(
      normalizeRoleCodes([
        "SUPER_ADMIN",
        "super_admin",
        "HQ_OPERATOR",
        "not-a-role",
      ]),
    ).toEqual(["system_admin", "hq_accountant"]);
  });

  it("enforces view, operate, and approve capabilities on branch scopes", () => {
    const restrictedScope = {
      ...branchScope,
      can_view: false,
      can_operate: false,
      can_approve: false,
    };

    expect(
      canAccessScopeAction(restrictedScope, "view", ["receptionist"]),
    ).toBe(false);
    expect(
      canAccessScopeAction(restrictedScope, "operate", ["coordinator"]),
    ).toBe(false);
    expect(
      canAccessScopeAction(restrictedScope, "approve", ["branch_manager"]),
    ).toBe(false);
    expect(
      canAccessScopeAction(restrictedScope, "approve", ["system_admin"]),
    ).toBe(true);
    expect(
      canAccessScopeAction(
        { ...restrictedScope, canView: true },
        "view",
        ["receptionist"],
      ),
    ).toBe(true);
  });

  it("limits HQ operators to HQ scopes while allowing SUPER_ADMIN scope bypass", () => {
    const hqRole = normalizeRoleCodes(["HQ_OPERATOR"]);
    expect(
      canAccessScopeAction(
        { ...branchScope, scope_type: "hq_all", can_view: false },
        "view",
        hqRole,
      ),
    ).toBe(false);
    expect(canAccessScopeAction(branchScope, "view", hqRole)).toBe(false);
    expect(canAccessScopeAction(null, "view", ["system_admin"])).toBe(true);
  });

  it("hides navigation when view or operation scope capabilities are denied", () => {
    useAuthStore.setState({
      roles: ["receptionist"],
      permissions: ["shipment.read", "shipment.create"],
      isAuthenticated: true,
    });
    useBranchScopeStore.setState({
      scopes: [branchScope],
      activeScope: { ...branchScope, can_view: false, can_operate: false },
      activeBranchId: branchScope.branch_id,
      activeWarehouseId: null,
    });

    renderSidebar();

    expect(screen.queryByRole("link", { name: "Chi tiết vận đơn" })).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Nhập vận đơn hàng loạt" }),
    ).toBeNull();
  });

  it("shows operational navigation to API-authenticated super admins without a wildcard permission", () => {
    vi.stubEnv("VITE_USE_MOCK", "false");
    useAuthStore.setState({
      roles: normalizeRoleCodes(["super_admin"]),
      permissions: ["shipment.read", "finance.read", "reports.read"],
      isAuthenticated: true,
    });

    renderSidebar();

    expect(screen.getByRole("link", { name: "Tạo vận đơn" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Nhập kho" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Thu COD tại bưu cục" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Báo cáo & phân tích" })).toBeTruthy();
  });

  it("normalizes real 401/403/422 responses and retains validation details", () => {
    const unauthorized = normalizeApiError({
      message: "Unauthorized",
      response: { status: 401, data: { message: "Phiên đã hết hạn." } },
    });
    const forbidden = normalizeApiError({
      message: "Forbidden",
      response: {
        status: 403,
        data: { error: { code: "403_BRANCH_SCOPE", message: "Sai phạm vi." } },
      },
    });
    const validation = normalizeApiError({
      message: "Unprocessable Entity",
      response: {
        status: 422,
        data: {
          message: "Dữ liệu không hợp lệ.",
          errors: {
            "user_branch_scopes.0.can_view": ["Quyền xem là bắt buộc."],
          },
        },
      },
    });

    expect(unauthorized.error.code).toBe("401_UNAUTHORIZED");
    expect(forbidden.error.code).toBe("403_BRANCH_SCOPE");
    expect(validation.error.code).toBe("422_VALIDATION_ERROR");
    expect(getApiErrorMessage(validation)).toContain(
      "user_branch_scopes.0.can_view: Quyền xem là bắt buộc.",
    );
    expect(isApiClientNetworkError(validation)).toBe(false);
    expect(
      isApiClientNetworkError(
        normalizeApiError(new Error("Network Error"), undefined, true),
      ),
    ).toBe(true);
  });
});
