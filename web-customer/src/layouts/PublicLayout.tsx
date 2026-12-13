import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Mail,
  MapPin,
  Menu,
  Phone,
  Search,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HeaderAuthStatus } from "@/features/auth/components/HeaderAuthStatus";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import { SERVICE_MENU_TREE } from "@/features/services/data/servicesData";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const primaryLinks = [
  { to: "/", label: "Trang chủ", end: true },
  { to: "/tracking", label: "Tra cứu vận đơn" },
  { to: "/branches", label: "Tìm bưu cục" },
  { to: "/rate-calculator", label: "Ước tính cước" },
];

export function PublicLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isServiceMenuOpen, setIsServiceMenuOpen] = useState(false);
  const [activeSubMenuSlug, setActiveSubMenuSlug] = useState<string | null>("van-tai");
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const isAuthenticated = useCustomerAuthStore((state) => state.isAuthenticated);
  const location = useLocation();
  const isHomePage = location.pathname === "/";
  const isServicePage = location.pathname.startsWith("/services");
  const isFullBleedPage = isHomePage || isServicePage;

  function handleNewsletterSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = newsletterEmail.trim();
    if (!email || !email.includes("@")) {
      toast.error("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }
    toast.success("Đã đăng ký nhận thông tin mới nhất từ VietCargo.");
    setNewsletterEmail("");
  }

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-20 w-full max-w-[1680px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-10 xl:px-14">
          <Link
            to="/"
            aria-label="Trang chủ VietCargo"
            className="flex shrink-0 items-center"
          >
            <BrandLogo variant="navbar" />
          </Link>

          <nav
            aria-label="Điều hướng chính"
            className="hidden items-center gap-1 lg:flex xl:gap-2"
          >
            {primaryLinks.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative whitespace-nowrap px-3.5 py-6 text-[15px] font-medium transition-colors hover:text-foreground xl:px-4 xl:text-base ${
                    isActive
                      ? "font-semibold text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-primary"
                      : "text-muted-foreground"
                  }`
                }
              >
                {label}
              </NavLink>
            ))}

            <div
              className="relative"
              onMouseEnter={() => {
                setIsServiceMenuOpen(true);
                setActiveSubMenuSlug("van-tai");
              }}
              onMouseLeave={() => setIsServiceMenuOpen(false)}
            >
              <Link
                to="/services/van-tai-duong-bo"
                aria-expanded={isServiceMenuOpen}
                className={`relative inline-flex items-center gap-1.5 whitespace-nowrap px-3.5 py-6 text-[15px] font-medium transition-colors hover:text-foreground xl:px-4 xl:text-base ${
                  isServicePage
                    ? "font-semibold text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-primary"
                    : "text-muted-foreground"
                }`}
              >
                <span>Dịch vụ</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </Link>

              {isServiceMenuOpen && (
                <div className="absolute left-0 top-full z-50 flex">
                  <div className="w-64 border bg-popover py-1.5 text-popover-foreground shadow-lg">
                    {SERVICE_MENU_TREE.map((item) => {
                      const hasChildren = Boolean(item.children?.length);
                      const isSubOpen = hasChildren && activeSubMenuSlug === item.slug;

                      return (
                        <div
                          key={item.slug}
                          onMouseEnter={() =>
                            setActiveSubMenuSlug(hasChildren ? item.slug : null)
                          }
                        >
                          <Link
                            to={item.to}
                            onClick={() => setIsServiceMenuOpen(false)}
                            className={`flex items-center justify-between px-5 py-3 text-[15px] transition-colors ${
                              isSubOpen
                                ? "bg-muted font-semibold text-primary"
                                : "text-foreground hover:bg-muted/70"
                            }`}
                          >
                            <span>{item.label}</span>
                            {hasChildren && (
                              <ChevronRight
                                className="h-4 w-4 shrink-0 text-primary"
                                aria-hidden="true"
                              />
                            )}
                          </Link>
                        </div>
                      );
                    })}
                  </div>

                  {SERVICE_MENU_TREE.map((item) => {
                    if (!item.children || activeSubMenuSlug !== item.slug) {
                      return null;
                    }

                    return (
                      <div
                        key={`${item.slug}-submenu`}
                        className="mt-11 w-64 self-start border border-l-0 bg-popover py-1.5 text-popover-foreground shadow-lg"
                      >
                        {item.children.map((subItem) => (
                          <Link
                            key={subItem.slug}
                            to={subItem.to}
                            onClick={() => setIsServiceMenuOpen(false)}
                            className="block px-5 py-3 text-[15px] text-foreground transition-colors hover:bg-muted/70 hover:text-primary"
                          >
                            {subItem.label}
                          </Link>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <NavLink
              to="/articles"
              className={({ isActive }) =>
                `relative whitespace-nowrap px-3.5 py-6 text-[15px] font-medium transition-colors hover:text-foreground xl:px-4 xl:text-base ${
                  isActive
                    ? "font-semibold text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-primary"
                    : "text-muted-foreground"
                }`
              }
            >
              Bài viết
            </NavLink>
            <NavLink
              to="/contact"
              className={({ isActive }) =>
                `relative hidden whitespace-nowrap px-3.5 py-6 text-[15px] font-medium transition-colors 2xl:inline-block 2xl:px-4 2xl:text-base ${
                  isActive
                    ? "text-foreground after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`
              }
            >
              Liên hệ
            </NavLink>
          </nav>

          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <Button asChild variant="ghost" size="icon" aria-label="Tra cứu nhanh">
              <Link to="/tracking">
                <Search className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Button>
            <HeaderAuthStatus className="flex items-center gap-2" />
          </div>

          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="lg:hidden"
                aria-label="Mở menu"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex flex-col overflow-y-auto">
              <SheetHeader>
                <SheetTitle>
                  <BrandLogo variant="navbar" />
                </SheetTitle>
              </SheetHeader>

              <nav aria-label="Điều hướng di động" className="mt-4 flex flex-col gap-1">
                {primaryLinks.map(({ to, label, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `rounded-md px-3 py-2.5 text-base font-medium transition-colors hover:bg-accent ${
                        isActive
                          ? "bg-accent font-semibold text-accent-foreground"
                          : "text-muted-foreground"
                      }`
                    }
                  >
                    {label}
                  </NavLink>
                ))}

                <div className="mt-3 border-t pt-3">
                  <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Dịch vụ vận tải & Logistics
                  </p>
                  {SERVICE_MENU_TREE.map((item) => (
                    <div key={item.slug} className="space-y-1">
                      <Link
                        to={item.to}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="block rounded-md px-3 py-2 text-[15px] font-medium text-foreground hover:bg-accent"
                      >
                        {item.label}
                      </Link>
                      {item.children?.map((subItem) => (
                        <Link
                          key={subItem.slug}
                          to={subItem.to}
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="block rounded-md py-1.5 pl-7 pr-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          {subItem.label}
                        </Link>
                      ))}
                    </div>
                  ))}
                </div>
              </nav>

              <HeaderAuthStatus
                className="mt-auto flex flex-col gap-2 pt-4"
                onNavigate={() => setIsMobileMenuOpen(false)}
              />
            </SheetContent>
          </Sheet>
        </div>
      </header>

      <main
        className={
          isFullBleedPage
            ? "w-full flex-1"
            : "mx-auto w-full max-w-[1680px] flex-1 px-4 py-8 sm:px-6 lg:px-10 xl:px-14"
        }
      >
        <Outlet />
      </main>

      <footer id="lien-he-footer" className="w-full border-t bg-background">
        <div className="w-full bg-primary text-primary-foreground">
          <div className="mx-auto flex w-full max-w-[1680px] flex-col items-stretch justify-between gap-4 px-4 py-7 sm:px-6 lg:flex-row lg:items-center lg:px-10 xl:px-14">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/15">
                <Mail className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-lg font-bold sm:text-xl">
                Nhận thông tin mới nhất từ VietCargo
              </p>
            </div>
            <form
              onSubmit={handleNewsletterSubmit}
              className="flex w-full max-w-lg items-center gap-2"
              noValidate
            >
              <label htmlFor="footer-newsletter-email" className="sr-only">
                Địa chỉ email
              </label>
              <Input
                id="footer-newsletter-email"
                type="email"
                value={newsletterEmail}
                onChange={(event) => setNewsletterEmail(event.target.value)}
                placeholder="Nhập địa chỉ Email"
                className="h-12 border-0 bg-background text-base text-foreground"
              />
              <Button
                type="submit"
                variant="secondary"
                size="lg"
                className="h-12 shrink-0 px-6 text-base font-semibold"
              >
                Đăng ký
              </Button>
            </form>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[1680px] space-y-12 px-4 py-14 sm:px-6 lg:px-10 xl:px-14">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-4">
              <h3 className="text-base font-bold uppercase tracking-wide text-foreground">
                Thông tin liên hệ
              </h3>
              <ul className="space-y-3 text-[15px] text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    Trung tâm Điều hành VietCargo — Khu Logistics & Kho vận Quốc gia
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>Tổng đài CSKH: 1900 8095</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>cskh@vietcargo.vn</span>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="text-base font-bold uppercase tracking-wide text-foreground">
                Hệ thống chi nhánh
              </h3>
              <ul className="space-y-3 text-[15px] text-muted-foreground">
                <li>
                  <p className="font-semibold text-foreground">
                    1. Chi nhánh Khai thác 1 – TP. Hà Nội
                  </p>
                  <p className="text-sm">Trung tâm Trung chuyển Miền Bắc</p>
                </li>
                <li>
                  <p className="font-semibold text-foreground">
                    2. Chi nhánh Khai thác 2 – TP. Đà Nẵng
                  </p>
                  <p className="text-sm">Trung tâm Trung chuyển Miền Trung</p>
                </li>
                <li>
                  <p className="font-semibold text-foreground">
                    3. Chi nhánh Khai thác 3 – TP. Hồ Chí Minh
                  </p>
                  <p className="text-sm">Trung tâm Trung chuyển Miền Nam</p>
                </li>
                <li>
                  <p className="font-semibold text-foreground">
                    4. Chi nhánh Khai thác 4 – TP. Cần Thơ
                  </p>
                  <p className="text-sm">Trung tâm Trung chuyển Đồng bằng Sông Cửu Long</p>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="text-base font-bold uppercase tracking-wide text-foreground">
                Dịch vụ trực tuyến
              </h3>
              <ul className="space-y-3 text-[15px] text-muted-foreground">
                <li>
                  <Link className="hover:text-foreground" to="/services/van-tai-duong-bo">
                    Dịch vụ vận tải đường bộ
                  </Link>
                </li>
                <li>
                  <Link className="hover:text-foreground" to="/tracking">
                    Tra cứu vận đơn
                  </Link>
                </li>
                <li>
                  <Link className="hover:text-foreground" to="/rate-calculator">
                    Ước tính cước phí
                  </Link>
                </li>
                <li>
                  <Link className="hover:text-foreground" to="/branches">
                    Tìm bưu cục gần nhất
                  </Link>
                </li>
                <li>
                  <Link
                    className="hover:text-foreground"
                    to={isAuthenticated ? "/customer/pickup-create" : "/login"}
                  >
                    Tạo yêu cầu gửi hàng
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="text-base font-bold uppercase tracking-wide text-foreground">
                Tài khoản & Hỗ trợ
              </h3>
              <ul className="space-y-3 text-[15px] text-muted-foreground">
                <li>
                  <Link
                    className="hover:text-foreground"
                    to={isAuthenticated ? "/customer/shipments" : "/login"}
                  >
                    Lịch sử vận đơn
                  </Link>
                </li>
                <li>
                  <Link
                    className="hover:text-foreground"
                    to={isAuthenticated ? "/customer/address-book" : "/login"}
                  >
                    Sổ địa chỉ khách hàng
                  </Link>
                </li>
                <li>
                  <Link className="hover:text-foreground" to="/register">
                    Đăng ký tài khoản mới
                  </Link>
                </li>
                <li>
                  <a className="hover:text-foreground" href="/#ve-chung-toi">
                    Giới thiệu VietCargo
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col items-start justify-between gap-6 border-t pt-8 sm:flex-row sm:items-center">
            <div className="space-y-2">
              <Link to="/" aria-label="Trang chủ VietCargo">
                <BrandLogo variant="full" className="h-16" />
              </Link>
              <p className="text-sm text-muted-foreground">
                Hệ thống giao nhận và chuyển phát trong nước — Nhanh, An Toàn, Tiện Lợi.
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={scrollToTop}
              className="gap-2 text-[15px]"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
              Về đầu trang
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}