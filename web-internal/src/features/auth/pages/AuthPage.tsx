import { useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  KeyRound,
  LoaderCircle,
  LogOut,
  MapPin,
  ShieldCheck,
  UserRound,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuthStore } from "@/core/stores/useAuthStore";
import { getScopeKey, useBranchScopeStore } from "@/core/stores/useBranchScopeStore";
import {
  getCurrentSessionApi,
  logoutApi,
} from "@/features/auth/api/auth.api";
import { ChangePasswordForm } from "@/features/auth/components/ChangePasswordForm";
import type { AuthMeData } from "@/features/auth/types/auth.types";
import { normalizeRoleCodes } from "@/core/auth/rbacAccess";
import type { ScopeType, UserBranchScope } from "@/types/rbac.types";
import { useNavigate } from "react-router-dom";

const SCOPE_LABELS: Record<ScopeType, string> = {
  hq_all: "Toàn quốc",
  region_center: "Trung tâm vùng",
  branch: "Chi nhánh",
  post_office: "Bưu cục",
  warehouse: "Kho",
};

export function AuthPage() {
  const navigate = useNavigate();
  const authUser = useAuthStore((state) => state.user);
  const authRoles = useAuthStore((state) => state.roles);
  const authPermissions = useAuthStore((state) => state.permissions);
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const logout = useAuthStore((state) => state.logout);
  const scopes = useBranchScopeStore((state) => state.scopes);
  const activeScope = useBranchScopeStore((state) => state.activeScope);
  const [profile, setProfile] = useState<AuthMeData | null>(
    authUser
      ? {
          user: authUser,
          roles: authRoles,
          permissions: authPermissions,
          branch_scopes: scopes,
        }
      : null,
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    getCurrentSessionApi()
      .then((response) => {
        if (!active) return;
        const data = response.data;
        const profileData: AuthMeData = {
          ...data,
          branch_scopes: Array.isArray(data.branch_scopes)
            ? data.branch_scopes
            : [],
          roles: Array.isArray(data.roles) ? data.roles : [],
          permissions: Array.isArray(data.permissions)
            ? data.permissions
            : [],
        };
        setProfile(profileData);
        updateProfile(
          profileData.user,
          normalizeRoleCodes(profileData.roles),
          profileData.permissions,
          profileData.branch_scopes ?? [],
        );
        setLoadError("");
      })
      .catch(() => {
        if (!active) return;
        setLoadError(
          "Không tải được hồ sơ mới nhất. Đang hiển thị thông tin phiên đã lưu.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [updateProfile]);

  async function handleLogout(): Promise<void> {
    setLoggingOut(true);
    try {
      await logoutApi();
      toast.success("Đã đăng xuất.");
    } catch {
      toast.error("Đã đăng xuất khỏi thiết bị này nhưng không thể thu hồi phiên trên máy chủ.");
    } finally {
      logout();
      setLoggingOut(false);
      navigate("/login", { replace: true });
    }
  }

  const isMustChangePassword =
    profile?.user.must_change_password === true ||
    profile?.user.must_change_password === 1;
  const currentScopeKey = activeScope ? getScopeKey(activeScope) : null;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <UserRound className="h-6 w-6 text-primary" aria-hidden="true" />
          <h1 className="text-2xl font-semibold tracking-tight">
            Tài khoản & xác thực
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Quản lý hồ sơ cá nhân, phạm vi truy cập và bảo mật phiên làm việc.
        </p>
      </header>

      {loadError ? (
        <p role="status" className="rounded-md border bg-muted/40 px-4 py-3 text-sm">
          {loadError}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="rounded-md bg-primary/10 p-2 text-primary">
              <UserRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <CardTitle className="text-lg">Thông tin cá nhân & vai trò</CardTitle>
              <CardDescription>
                Hồ sơ, quyền nghiệp vụ và phạm vi chi nhánh/kho được cấp.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {loading && !profile ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              Đang tải hồ sơ...
            </div>
          ) : profile ? (
            <>
              <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                <ProfileField label="Họ và tên" value={profile.user.full_name} />
                <ProfileField label="Mã nhân viên" value={profile.user.employee_code} />
                <ProfileField label="Email" value={profile.user.email} />
                <ProfileField label="Số điện thoại" value={profile.user.phone_masked} />
                <ProfileField
                  label="Loại tài khoản"
                  value={formatUserType(profile.user.user_type)}
                />
              </dl>

              <section className="space-y-2" aria-label="Vai trò">
                <h2 className="text-sm font-medium">Vai trò</h2>
                <div className="flex flex-wrap gap-2">
                  {profile.roles.length ? (
                    profile.roles.map((role) => (
                      <Badge key={role} variant="secondary">{formatRole(role)}</Badge>
                    ))
                  ) : (
                    <span className="text-sm text-muted-foreground">Chưa được gán vai trò.</span>
                  )}
                </div>
              </section>

              <section className="space-y-3" aria-label="Phạm vi chi nhánh và kho">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <h2 className="text-sm font-medium">Chi nhánh / kho được phân quyền</h2>
                </div>
                {profile.branch_scopes?.length ? (
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {profile.branch_scopes.map((scope) => (
                      <ScopeItem
                        key={getScopeKey(scope)}
                        scope={scope}
                        isActive={getScopeKey(scope) === currentScopeKey}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    Tài khoản chưa có phạm vi chi nhánh hoặc kho được cấp.
                  </p>
                )}
              </section>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Không có thông tin hồ sơ trong phiên đăng nhập hiện tại.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="rounded-md bg-primary/10 p-2 text-primary">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <CardTitle className="text-lg">Bảo mật tài khoản</CardTitle>
              <CardDescription>
                Mật khẩu mới cần tối thiểu 8 ký tự, có chữ hoa, chữ thường và số.
              </CardDescription>
            </div>
          </div>
          {isMustChangePassword ? (
            <p role="alert" className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Bạn cần đổi mật khẩu trước khi tiếp tục sử dụng các chức năng.
            </p>
          ) : null}
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="rounded-md bg-primary/10 p-2 text-primary">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <CardTitle className="text-lg">Phiên làm việc</CardTitle>
              <CardDescription>
                Phiên đăng nhập đang dùng trên thiết bị hiện tại.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2 text-sm">
            <p className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Đang đăng nhập · Client: <span className="font-medium">web_internal</span>
            </p>
            <p className="flex items-center gap-2 text-muted-foreground">
              {activeScope?.warehouse_id ? (
                <Warehouse className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Building2 className="h-4 w-4" aria-hidden="true" />
              )}
              Phạm vi đang chọn:{" "}
              <span className="font-medium text-foreground">
                {activeScope ? getScopeName(activeScope) : "Chưa chọn chi nhánh/kho"}
              </span>
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
          >
            {loggingOut ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-4 w-4" aria-hidden="true" />
            )}
            {loggingOut ? "Đang đăng xuất..." : "Đăng xuất"}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}

function ProfileField({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="break-words text-sm font-medium">{value || "—"}</dd>
    </div>
  );
}

function ScopeItem({
  scope,
  isActive,
}: {
  scope: UserBranchScope;
  isActive: boolean;
}) {
  return (
    <li className="rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{SCOPE_LABELS[scope.scope_type]}</Badge>
        {scope.is_primary ? <Badge variant="secondary">Mặc định</Badge> : null}
        {isActive ? <Badge>Đang chọn</Badge> : null}
      </div>
      <p className="mt-2 text-sm font-medium">{getScopeName(scope)}</p>
      {scope.branch_code || scope.warehouse_code ? (
        <p className="text-xs text-muted-foreground">
          {scope.branch_code ?? scope.warehouse_code}
        </p>
      ) : null}
    </li>
  );
}

function getScopeName(scope: UserBranchScope): string {
  if (scope.scope_type === "hq_all") return "Toàn bộ mạng lưới Vietcargo";
  if (scope.warehouse_name) return scope.warehouse_name;
  return scope.branch_name ?? SCOPE_LABELS[scope.scope_type];
}

function formatRole(role: string): string {
  return role.replaceAll("_", " ");
}

function formatUserType(userType: string | undefined): string {
  switch (userType) {
    case "staff":
      return "Nhân viên";
    case "customer":
      return "Khách hàng";
    case "system_dev":
      return "Quản trị hệ thống";
    default:
      return userType ?? "—";
  }
}
