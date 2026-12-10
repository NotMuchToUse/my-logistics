import { type AuthUserSession, hasAnyPermission } from "@/core/auth/resolveDefaultRoute";

export type FinanceFeature =
  | "cod_collection"
  | "branch_remittance"
  | "driver_payouts"
  | "finance_reports";

export function checkFinanceAccess(
  user: AuthUserSession | null | undefined,
  feature: FinanceFeature,
  activeScope: { scope_type?: string; branch_id?: number | null } | null | undefined
): { allowed: boolean; reason?: string } {
  if (!user) return { allowed: false, reason: "Chưa đăng nhập." };

  const role = user.role_code ?? user.role ?? "";
  const perms = user.permissions ?? [];
  const isHqRole = role === "system_admin" || role === "hq_accountant";
  const isBranchRole = role === "branch_accountant";

  if (!isHqRole && !isBranchRole) {
    return { allowed: false, reason: "Vai trò của bạn không thuộc phân hệ kế toán." };
  }

  if (perms.length > 0 && !hasAnyPermission(perms, ["finance.read"])) {
    return { allowed: false, reason: "Tài khoản chưa được cấp quyền xem dữ liệu tài chính (finance.read)." };
  }

  if (feature === "cod_collection") {
    if (!isBranchRole && role !== "system_admin") {
      return { allowed: false, reason: "Chỉ kế toán chi nhánh mới thực hiện thu tiền COD trực tiếp từ tài xế." };
    }
    if (!activeScope?.branch_id) {
      return { allowed: false, reason: "Vui lòng chọn một chi nhánh cụ thể để thu tiền COD." };
    }
    return { allowed: true };
  }

  if (isHqRole) {
    return { allowed: true };
  }

  if (isBranchRole) {
    if (!activeScope?.branch_id) {
      return { allowed: false, reason: "Tài khoản kế toán chi nhánh chưa được gán chi nhánh làm việc." };
    }
    return { allowed: true };
  }

  return { allowed: false, reason: "Không đủ quyền truy cập phạm vi này." };
}

