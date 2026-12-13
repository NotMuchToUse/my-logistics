import { lazy, Suspense, useEffect, useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import { PublicLayout } from "@/layouts/PublicLayout";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import { logoutSessionApi } from "@/features/account-dashboard/api/account-dashboard.api";
import { AccountDashboardDialog } from "@/features/account-dashboard/components/AccountDashboardDialog";
import { useAccountDashboardStore } from "@/features/account-dashboard/stores/useAccountDashboardStore";
import type { AccountSubModal } from "@/features/account-dashboard/types/account-dashboard.types";
import { HomePage } from "@/features/home/pages/HomePage";
import { ServiceDetailPage } from "@/features/services/pages/ServiceDetailPage";

const AuthPage = lazy(() =>
  import("@/features/auth/pages/AuthPage").then((module) => ({
    default: module.AuthPage,
  })),
);
const TrackingPage = lazy(() =>
  import("@/features/tracking/pages/TrackingPage").then((module) => ({
    default: module.TrackingPage,
  })),
);
const BranchLocatorPage = lazy(() =>
  import("@/features/branch-locator/pages/BranchLocatorPage").then(
    (module) => ({ default: module.BranchLocatorPage }),
  ),
);
const RateCalculatorPage = lazy(() =>
  import("@/features/rate-calculator/pages/RateCalculatorPage").then(
    (module) => ({ default: module.RateCalculatorPage }),
  ),
);
const ArticlesListPage = lazy(() =>
  import("@/features/articles/pages/ArticlesListPage").then((module) => ({
    default: module.ArticlesListPage,
  })),
);
const ArticleDetailPage = lazy(() =>
  import("@/features/articles/pages/ArticleDetailPage").then((module) => ({
    default: module.ArticleDetailPage,
  })),
);

const ContactPage = lazy(() =>
  import("@/features/contact/pages/ContactPage").then((module) => ({
    default: module.ContactPage,
  })),
);

function PageLoading() {
  return (
    <p
      role="status"
      className="py-8 text-center text-sm text-muted-foreground"
    >
      Đang tải màn hình…
    </p>
  );
}

function NotFoundPage() {
  return (
    <section className="space-y-3 py-12 text-center">
      <h1 className="text-2xl font-bold">Không tìm thấy trang</h1>
      <p className="text-sm text-muted-foreground">
        Đường dẫn bạn truy cập không tồn tại.
      </p>
    </section>
  );
}

/**
 * Intercepts legacy /customer/* URLs (including internal cross-links) and opens
 * the matching popup instead of rendering standalone dashboard pages.
 */
function CustomerPopupRedirect({ subModal }: { subModal?: AccountSubModal }) {
  const isAuthenticated = useCustomerAuthStore(
    (state) => state.isAuthenticated,
  );
  const openDashboard = useAccountDashboardStore(
    (state) => state.openDashboard,
  );
  const openSubModal = useAccountDashboardStore((state) => state.openSubModal);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/login", { replace: true });
      return;
    }

    openDashboard("overview");
    if (subModal) {
      openSubModal(subModal);
    }
    navigate("/", { replace: true });
  }, [isAuthenticated, navigate, openDashboard, openSubModal, subModal]);

  return null;
}

/**
 * Mounts the account dashboard dialog once inside BrowserRouter so header
 * triggers never create duplicate dialogs across responsive layouts.
 */
function AccountDashboardHost() {
  const isAuthenticated = useCustomerAuthStore(
    (state) => state.isAuthenticated,
  );
  const clearSession = useCustomerAuthStore((state) => state.logout);
  const closeAll = useAccountDashboardStore((state) => state.closeAll);
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  if (!isAuthenticated) {
    return null;
  }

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
      clearSession();
      useCustomerAuthStore.persist.clearStorage();
      navigate("/login", { replace: true });
    }
  }

  return (
    <AccountDashboardDialog
      onLogout={handleLogout}
      isLoggingOut={isLoggingOut}
    />
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          element={
            <Suspense fallback={<PageLoading />}>
              <PublicLayout />
            </Suspense>
          }
        >
          <Route index element={<HomePage />} />
          <Route path="services" element={<ServiceDetailPage />} />
          <Route path="services/:slug" element={<ServiceDetailPage />} />
          <Route path="tracking" element={<TrackingPage />} />
          <Route path="branches" element={<BranchLocatorPage />} />
          <Route path="rate-calculator" element={<RateCalculatorPage />} />
          <Route path="articles" element={<ArticlesListPage />} />
          <Route path="articles/:slug" element={<ArticleDetailPage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="login" element={<AuthPage />} />
          <Route path="register" element={<AuthPage />} />
          <Route path="customer" element={<CustomerPopupRedirect />} />
          <Route
            path="customer/address-book"
            element={<CustomerPopupRedirect subModal="address-book" />}
          />
          <Route
            path="customer/pickup-create"
            element={<CustomerPopupRedirect subModal="pickup" />}
          />
          <Route
            path="customer/shipments"
            element={<CustomerPopupRedirect subModal="shipments" />}
          />
          <Route path="not-found" element={<NotFoundPage />} />
          <Route path="*" element={<Navigate to="/not-found" replace />} />
        </Route>
      </Routes>
      <AccountDashboardHost />
    </BrowserRouter>
  );
}
