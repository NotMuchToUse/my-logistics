import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  changePasswordApi,
  extractAccountApiError,
} from "../api/account-dashboard.api";
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from "../schemas/change-password.schema";

interface AccountSecurityTabProps {
  mustChangePassword: boolean;
  isLoggingOut: boolean;
  onPasswordChanged: () => void;
  onLogout: () => Promise<void>;
}

const DEFAULT_VALUES: ChangePasswordFormValues = {
  current_password: "",
  new_password: "",
  new_password_confirmation: "",
};

/**
 * Renders the password change form and session logout controls.
 * Input: security flags and logout/refresh callbacks.
 * Output: interactive security tab panel.
 */
export function AccountSecurityTab({
  mustChangePassword,
  isLoggingOut,
  onPasswordChanged,
  onLogout,
}: AccountSecurityTabProps) {
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: DEFAULT_VALUES,
  });

  async function onSubmit(values: ChangePasswordFormValues): Promise<void> {
    try {
      await changePasswordApi(values);
      reset(DEFAULT_VALUES);
      toast.success(
        "Đổi mật khẩu thành công. Các phiên đăng nhập khác đã được thu hồi.",
      );
      onPasswordChanged();
    } catch (error: unknown) {
      const parsed = extractAccountApiError(
        error,
        "Không thể đổi mật khẩu. Vui lòng thử lại.",
      );

      for (const field of [
        "current_password",
        "new_password",
        "new_password_confirmation",
      ] as const) {
        const message = parsed.fieldErrors[field];
        if (message) {
          setError(field, { type: "server", message });
        }
      }

      setError("root.server", {
        type: "server",
        message: parsed.message,
      });
    }
  }

  return (
    <div className="space-y-5">
      {mustChangePassword && (
        <div
          className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
          role="alert"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Tài khoản của bạn đang được yêu cầu đổi mật khẩu trước khi tiếp tục
            sử dụng lâu dài.
          </p>
        </div>
      )}

      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle className="text-lg">Đổi mật khẩu</CardTitle>
          </div>
          <CardDescription className="text-sm">
            Mật khẩu mới tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            noValidate
            onSubmit={handleSubmit(onSubmit)}
          >
            {errors.root?.server?.message && (
              <div
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3.5 text-sm text-destructive"
                role="alert"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{errors.root.server.message}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="dashboard-current-password" className="text-sm">
                Mật khẩu hiện tại
              </Label>
              <div className="relative">
                <Input
                  id="dashboard-current-password"
                  type={showCurrent ? "text" : "password"}
                  autoComplete="current-password"
                  className="h-10 pr-10 text-sm"
                  aria-invalid={Boolean(errors.current_password)}
                  {...register("current_password")}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                  aria-label={showCurrent ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  onClick={() => setShowCurrent((prev) => !prev)}
                >
                  {showCurrent ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
              </div>
              {errors.current_password?.message && (
                <p className="text-sm text-destructive" role="alert">
                  {errors.current_password.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="dashboard-new-password" className="text-sm">
                  Mật khẩu mới
                </Label>
                <div className="relative">
                  <Input
                    id="dashboard-new-password"
                    type={showNew ? "text" : "password"}
                    autoComplete="new-password"
                    className="h-10 pr-10 text-sm"
                    aria-invalid={Boolean(errors.new_password)}
                    {...register("new_password")}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                    aria-label={showNew ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    onClick={() => setShowNew((prev) => !prev)}
                  >
                    {showNew ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </Button>
                </div>
                {errors.new_password?.message && (
                  <p className="text-sm text-destructive" role="alert">
                    {errors.new_password.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="dashboard-confirm-password" className="text-sm">
                  Xác nhận mật khẩu mới
                </Label>
                <div className="relative">
                  <Input
                    id="dashboard-confirm-password"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    className="h-10 pr-10 text-sm"
                    aria-invalid={Boolean(errors.new_password_confirmation)}
                    {...register("new_password_confirmation")}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                    aria-label={showConfirm ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    onClick={() => setShowConfirm((prev) => !prev)}
                  >
                    {showConfirm ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </Button>
                </div>
                {errors.new_password_confirmation?.message && (
                  <p className="text-sm text-destructive" role="alert">
                    {errors.new_password_confirmation.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" size="default" disabled={isSubmitting}>
                {isSubmitting ? (
                  <LoaderCircle
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                )}
                {isSubmitting ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-base font-medium text-foreground">
              Phiên đăng nhập hiện tại
            </p>
            <p className="text-sm text-muted-foreground">
              Khi đổi mật khẩu, tất cả token đăng nhập ở thiết bị khác sẽ tự
              động bị vô hiệu hóa. Đăng xuất sẽ thu hồi token trên thiết bị này.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="shrink-0 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={isLoggingOut}
            onClick={() => void onLogout()}
          >
            {isLoggingOut ? (
              <LoaderCircle
                className="h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <LogOut className="h-4 w-4" aria-hidden="true" />
            )}
            Đăng xuất
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
