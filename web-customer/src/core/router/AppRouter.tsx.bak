import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";
import { PublicLayout } from "@/layouts/PublicLayout";
import { CustomerLayout } from "@/layouts/CustomerLayout";
import { ProtectedRoute } from "@/core/guards/ProtectedRoute";
import { HomePage } from "@/features/home/pages/HomePage";
import { ServiceDetailPage } from "@/features/services/pages/ServiceDetailPage";

const AuthPage = lazy(() => import("@/features/auth/pages/AuthPage").then((module) => ({ default: module.AuthPage })));
const TrackingPage = lazy(() => import("@/features/tracking/pages/TrackingPage").then((module) => ({ default: module.TrackingPage })));
const BranchLocatorPage = lazy(() => import("@/features/branch-locator/pages/BranchLocatorPage").then((module) => ({ default: module.BranchLocatorPage })));
const RateCalculatorPage = lazy(() => import("@/features/rate-calculator/pages/RateCalculatorPage").then((module) => ({ default: module.RateCalculatorPage })));
const AddressBookPage = lazy(() => import("@/features/address-book/pages/AddressBookPage").then((module) => ({ default: module.AddressBookPage })));
const PickupCreatePage = lazy(() => import("@/features/pickup-create/pages/PickupCreatePage").then((module) => ({ default: module.PickupCreatePage })));
const MyShipmentsPage = lazy(() => import("@/features/my-shipments/pages/MyShipmentsPage").then((module) => ({ default: module.MyShipmentsPage })));
const ArticlesListPage = lazy(() => import("@/features/articles/pages/ArticlesListPage").then((module) => ({ default: module.ArticlesListPage })));
const ArticleDetailPage = lazy(() => import("@/features/articles/pages/ArticleDetailPage").then((module) => ({ default: module.ArticleDetailPage })));

function PageLoading() {
  return <p role="status" className="py-8 text-center text-sm text-muted-foreground">Đang tải màn hình…</p>;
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

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Suspense fallback={<PageLoading />}><PublicLayout /></Suspense>}>
          <Route index element={<HomePage />} />
          <Route path="services" element={<ServiceDetailPage />} />
          <Route path="services/:slug" element={<ServiceDetailPage />} />
          <Route path="tracking" element={<TrackingPage />} />
          <Route path="branches" element={<BranchLocatorPage />} />
          <Route path="rate-calculator" element={<RateCalculatorPage />} />
          <Route path="articles" element={<ArticlesListPage />} />
          <Route path="articles/:slug" element={<ArticleDetailPage />} />
          <Route path="login" element={<AuthPage />} />
          <Route path="register" element={<AuthPage />} />
          <Route path="not-found" element={<NotFoundPage />} />
          <Route path="*" element={<Navigate to="/not-found" replace />} />
        </Route>
        <Route
          path="customer"
          element={
            <Suspense fallback={<PageLoading />}>
              <ProtectedRoute>
                <CustomerLayout />
              </ProtectedRoute>
            </Suspense>
          }
        >
          <Route
            index
            element={<Navigate to="/customer/shipments" replace />}
          />
          <Route path="address-book" element={<AddressBookPage />} />
          <Route path="pickup-create" element={<PickupCreatePage />} />
          <Route path="shipments" element={<MyShipmentsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}