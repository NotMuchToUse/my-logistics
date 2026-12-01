import {
  ArrowRight,
  MapPin,
  PackageCheck,
  PackagePlus,
  Search,
  Truck,
} from "lucide-react";
import { lazy, Suspense, useState } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import { PublicLayout } from "@/layouts/PublicLayout";
import { CustomerLayout } from "@/layouts/CustomerLayout";
import { ProtectedRoute } from "@/core/guards/ProtectedRoute";
const AuthPage = lazy(() => import("@/features/auth/pages/AuthPage").then((module) => ({ default: module.AuthPage })));
const TrackingPage = lazy(() => import("@/features/tracking/pages/TrackingPage").then((module) => ({ default: module.TrackingPage })));
const BranchLocatorPage = lazy(() => import("@/features/branch-locator/pages/BranchLocatorPage").then((module) => ({ default: module.BranchLocatorPage })));
const RateCalculatorPage = lazy(() => import("@/features/rate-calculator/pages/RateCalculatorPage").then((module) => ({ default: module.RateCalculatorPage })));
const AddressBookPage = lazy(() => import("@/features/address-book/pages/AddressBookPage").then((module) => ({ default: module.AddressBookPage })));
const PickupCreatePage = lazy(() => import("@/features/pickup-create/pages/PickupCreatePage").then((module) => ({ default: module.PickupCreatePage })));
const MyShipmentsPage = lazy(() => import("@/features/my-shipments/pages/MyShipmentsPage").then((module) => ({ default: module.MyShipmentsPage })));

function PageLoading() {
  return <p role="status" className="py-8 text-center text-sm text-muted-foreground">Đang tải màn hình…</p>;
}

function HomePage() {
  const [trackingCode, setTrackingCode] = useState("");
  const [trackingError, setTrackingError] = useState("");
  const isAuthenticated = useCustomerAuthStore((state) => state.isAuthenticated);
  const navigate = useNavigate();

  function submitTracking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = trackingCode.trim();

    if (!code) {
      setTrackingError("Vui lòng nhập mã vận đơn.");
      return;
    }

    setTrackingError("");
    navigate(`/tracking?code=${encodeURIComponent(code)}`);
  }

  return (
    <section className="mx-auto w-full max-w-7xl space-y-12 py-4 sm:space-y-16 sm:py-8">
      <div className="grid items-center gap-8 rounded-2xl bg-muted/40 p-6 sm:p-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)] lg:gap-12 lg:p-14">
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-sm text-muted-foreground">
            <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
            Dịch vụ chuyển phát trong nước
          </div>
          <div className="space-y-3">
            <h1 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
              Gửi hàng thuận tiện, theo dõi hành trình dễ dàng
            </h1>
            <p className="max-w-xl text-muted-foreground sm:text-lg">
              Tra cứu vận đơn, tìm bưu cục và ước tính cước phí trên một nền
              tảng.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link to={isAuthenticated ? "/customer/pickup-create" : "/login"}>
                <PackagePlus className="h-4 w-4" aria-hidden="true" />
                Tạo yêu cầu gửi hàng
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to="/rate-calculator">Ước tính cước phí</Link>
            </Button>
          </div>
        </div>

        <Card className="w-full shadow-md">
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">Tra cứu vận đơn</h2>
              <p className="text-sm text-muted-foreground">
                Nhập mã vận đơn để xem trạng thái và hành trình.
              </p>
            </div>
            <form className="space-y-3" onSubmit={submitTracking} noValidate>
              <label htmlFor="home-tracking-code" className="sr-only">
                Mã vận đơn
              </label>
              <Input
                id="home-tracking-code"
                value={trackingCode}
                onChange={(event) => setTrackingCode(event.target.value)}
                placeholder="Nhập mã vận đơn"
                autoComplete="off"
                aria-invalid={Boolean(trackingError)}
                aria-describedby={
                  trackingError ? "home-tracking-error" : undefined
                }
              />
              {trackingError && (
                <p
                  id="home-tracking-error"
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {trackingError}
                </p>
              )}
              <Button type="submit" className="w-full">
                <Search className="h-4 w-4" aria-hidden="true" />
                Tra cứu
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Dịch vụ dành cho bạn
          </h2>
          <p className="text-sm text-muted-foreground sm:text-base">
            Chọn chức năng để tiếp tục.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <HomeServiceCard
            to="/tracking"
            icon={PackageCheck}
            title="Tra cứu vận đơn"
            description="Xem trạng thái và các mốc hành trình giao hàng."
          />
          <HomeServiceCard
            to="/rate-calculator"
            icon={Truck}
            title="Ước tính cước phí"
            description="Nhập thông tin kiện hàng để xem cước phí dự kiến."
          />
          <HomeServiceCard
            to="/branches"
            icon={MapPin}
            title="Tìm bưu cục"
            description="Tìm bưu cục theo khu vực và xem vị trí trên bản đồ."
          />
          <HomeServiceCard
            to={isAuthenticated ? "/customer/pickup-create" : "/login"}
            icon={PackagePlus}
            title="Tạo yêu cầu gửi hàng"
            description="Tạo yêu cầu lấy hàng hoặc mang hàng đến bưu cục."
          />
          <HomeServiceCard
            to={isAuthenticated ? "/customer/shipments" : "/login"}
            icon={PackageCheck}
            title="Lịch sử vận đơn"
            description="Xem các vận đơn và yêu cầu gửi hàng của bạn."
          />
          <HomeServiceCard
            to={isAuthenticated ? "/customer/address-book" : "/login"}
            icon={MapPin}
            title="Sổ địa chỉ"
            description="Quản lý địa chỉ gửi và nhận hàng đã lưu."
          />
        </div>
      </div>
    </section>
  );
}

function HomeServiceCard({
  to,
  icon: Icon,
  title,
  description,
}: {
  to: string;
  icon: typeof PackageCheck;
  title: string;
  description: string;
}) {
  return (
    <Link
      to={to}
      className="group min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Card className="h-full transition-colors group-hover:border-primary/40 group-hover:bg-muted/30">
        <CardContent className="flex h-full items-start gap-4 p-5">
          <span className="rounded-md bg-primary/10 p-2.5 text-primary">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 space-y-1">
            <span className="block font-semibold">{title}</span>
            <span className="block text-sm text-muted-foreground">
              {description}
            </span>
          </span>
        </CardContent>
      </Card>
    </Link>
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

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Suspense fallback={<PageLoading />}><PublicLayout /></Suspense>}>
          <Route index element={<HomePage />} />
          <Route path="tracking" element={<TrackingPage />} />
          <Route path="branches" element={<BranchLocatorPage />} />
          <Route path="rate-calculator" element={<RateCalculatorPage />} />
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
