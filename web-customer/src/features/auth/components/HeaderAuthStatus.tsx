import { LogOut, UserRound } from "lucide-react";
import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import { useCustomerAuth } from "@/features/auth/hooks/useCustomerAuth";
import { cn } from "@/lib/utils";

interface HeaderAuthStatusProps {
  className?: string;
  onNavigate?: () => void;
}

export function HeaderAuthStatus({
  className,
  onNavigate,
}: HeaderAuthStatusProps) {
  const isAuthenticated = useCustomerAuthStore(
    (state) => state.isAuthenticated,
  );
  const user = useCustomerAuthStore((state) => state.user);
  const customer = useCustomerAuthStore((state) => state.customer);
  const clearSession = useCustomerAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const { logout } = useCustomerAuth();

  useEffect(() => {
    if (user?.user_type === "system_admin") {
      clearSession();
      useCustomerAuthStore.persist.clearStorage();
      navigate("/login", { replace: true });
    }
  }, [clearSession, navigate, user?.user_type]);

  const displayName =
    user?.full_name ||
    customer?.full_name ||
    user?.email ||
    user?.public_id ||
    "Tài khoản";

  if (isAuthenticated) {
    return (
      <div className={cn("shrink-0 whitespace-nowrap", className)}>
        <Link
          to="/customer/shipments"
          onClick={onNavigate}
          title={displayName}
          className="flex items-center gap-2.5 rounded-lg border bg-muted/40 px-3 py-1.5 text-sm transition-colors hover:bg-accent"
        >
          <UserRound className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="max-w-[150px] truncate font-medium text-foreground">
            {displayName}
          </span>
          <Badge variant="secondary" className="hidden xl:inline-flex">
            Đang hoạt động
          </Badge>
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0 whitespace-nowrap text-sm"
          onClick={() => {
            logout();
            onNavigate?.();
          }}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Đăng xuất</span>
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("shrink-0 whitespace-nowrap", className)}>
      <Button asChild variant="ghost" size="default" className="whitespace-nowrap text-[15px]">
        <Link to="/login" onClick={onNavigate}>
          <UserRound className="h-4 w-4" aria-hidden="true" />
          <span>Đăng nhập</span>
        </Link>
      </Button>
      <Button asChild size="default" className="whitespace-nowrap text-[15px]">
        <Link to="/register" onClick={onNavigate}>
          <span>Đăng ký</span>
        </Link>
      </Button>
    </div>
  );
}