import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import { logoutSessionApi } from "@/features/account-dashboard/api/account-dashboard.api";
import { useAccountDashboardStore } from "@/features/account-dashboard/stores/useAccountDashboardStore";
import { useCustomerAuth } from "@/features/auth/hooks/useCustomerAuth";
import { cn } from "@/lib/utils";

interface HeaderAuthStatusProps {
  className?: string;
  onNavigate?: () => void;
}

/**
 * Displays login/register links or the authenticated user trigger that opens
 * the singleton AccountDashboardDialog popup.
 */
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
  const isDashboardOpen = useAccountDashboardStore((state) => state.isOpen);
  const openDashboard = useAccountDashboardStore(
    (state) => state.openDashboard,
  );
  const closeAll = useAccountDashboardStore((state) => state.closeAll);
  const navigate = useNavigate();
  const { logout } = useCustomerAuth();

  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (user?.user_type === "system_admin") {
      closeAll();
      clearSession();
      useCustomerAuthStore.persist.clearStorage();
      navigate("/login", { replace: true });
    }
  }, [clearSession, closeAll, navigate, user?.user_type]);

  const displayName =
    user?.full_name ||
    customer?.full_name ||
    user?.email ||
    user?.public_id ||
    "Tài khoản";

  async function handleLogout(): Promise<void> {
    if (isLoggingOut) {
      return;
    }

    setIsLoggingOut(true);
    try {
      await logoutSessionApi();
    } catch {
      // Clear local session even if server token was already invalidated.
    } finally {
      setIsLoggingOut(false);
      closeAll();
      logout();
      onNavigate?.();
    }
  }

  if (isAuthenticated) {
    return (
      <div className={cn("shrink-0 whitespace-nowrap", className)}>
        <button
          type="button"
          onClick={() => {
            openDashboard("overview");
            onNavigate?.();
          }}
          title="Mở bảng điều khiển tài khoản"
          aria-haspopup="dialog"
          aria-expanded={isDashboardOpen}
          className="flex items-center gap-2.5 rounded-lg border bg-muted/40 px-3 py-1.5 text-sm transition-colors hover:bg-accent"
        >
          <UserRound
            className="h-4 w-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span className="max-w-[150px] truncate font-medium text-foreground">
            {displayName}
          </span>
          <Badge variant="secondary" className="hidden xl:inline-flex">
            Đang hoạt động
          </Badge>
          <ChevronDown
            className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0 whitespace-nowrap text-sm"
          disabled={isLoggingOut}
          onClick={() => void handleLogout()}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Đăng xuất</span>
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("shrink-0 whitespace-nowrap", className)}>
      <Button
        asChild
        variant="ghost"
        size="default"
        className="whitespace-nowrap text-[15px]"
      >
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
