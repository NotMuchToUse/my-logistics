import { ContactRound, Menu, Package, PackagePlus } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { HeaderAuthStatus } from "@/features/auth/components/HeaderAuthStatus";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useState } from "react";

const customerLinks = [
  {
    to: "/customer/address-book",
    label: "Sổ địa chỉ",
    icon: ContactRound,
  },
  {
    to: "/customer/pickup-create",
    label: "Tạo yêu cầu gửi hàng",
    icon: PackagePlus,
  },
  {
    to: "/customer/shipments",
    label: "Lịch sử vận đơn",
    icon: Package,
  },
];

export function CustomerLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-20 w-full max-w-[1680px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 xl:px-14">
          <Link to="/" aria-label="Trang chủ VietCargo" className="flex shrink-0 items-center">
            <BrandLogo variant="navbar" />
          </Link>
          <HeaderAuthStatus className="flex min-w-0 items-center gap-2" />
        </div>
      </header>

      <div className="mx-auto grid min-h-[calc(100vh-5rem)] w-full max-w-[1680px] grid-cols-1 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10 lg:px-10 xl:px-14">
        <div className="flex items-center justify-between lg:hidden">
          <p className="text-base font-semibold">Khu vực khách hàng</p>
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Mở menu khách hàng"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex flex-col">
              <SheetHeader>
                <SheetTitle>Khu vực khách hàng</SheetTitle>
              </SheetHeader>
              <CustomerNavigation
                onNavigate={() => setIsMobileMenuOpen(false)}
              />
              <HeaderAuthStatus
                className="mt-auto flex flex-col gap-2"
                onNavigate={() => setIsMobileMenuOpen(false)}
              />
            </SheetContent>
          </Sheet>
        </div>

        <aside className="hidden min-w-0 lg:block">
          <CustomerNavigation />
        </aside>

        <main className="min-w-0 py-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function CustomerNavigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Điều hướng khách hàng" className="flex flex-col gap-2">
      {customerLinks.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-[15px] font-medium transition-colors ${
              isActive
                ? "bg-secondary text-secondary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            }`
          }
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}