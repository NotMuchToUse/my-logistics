import {
  ArrowRight,
  ChevronRight,
  MapPin,
  PackageCheck,
  Plane,
  Truck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ServiceCardSlider } from "@/features/services/components/ServiceCardSlider";
import {
  SUPPORT_SERVICE_CARDS,
  TRANSPORT_SERVICE_CARDS,
} from "@/features/services/data/servicesData";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ABOUT_TARGET_HREF = "#dich-vu-van-tai";

const OVERVIEW_METRICS = [
  {
    id: "fleet",
    value: "+5.000 Xe tải",
    label: "Hệ thống xe & container đa tải trọng",
    icon: Truck,
  },
  {
    id: "coverage",
    value: "34/34 Tỉnh thành",
    label: "Mạng lưới phủ khắp cả nước",
    icon: MapPin,
  },
  {
    id: "airports",
    value: "+220 Sân bay",
    label: "Kết nối hàng không quốc tế",
    icon: Plane,
  },
  {
    id: "hubs",
    value: "+5.000 Điểm giao",
    label: "Mạng lưới khai thác toàn quốc",
    icon: PackageCheck,
  },
];

// ---------------------------------------------------------------------------
// ServicesOverviewPage
// Output: trang tong quan /services (Hero, Banner KPI, 2 nhom ServiceCardSlider)
// ---------------------------------------------------------------------------

export function ServicesOverviewPage() {
  const [bannerUnavailable, setBannerUnavailable] = useState(false);

  useEffect(() => {
    document.title = "Hệ sinh thái dịch vụ Logistics & Chuyển phát | VietCargo";
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement("meta");
      metaDesc.setAttribute("name", "description");
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute(
      "content",
      "Giải pháp vận tải đa phương thức, kho bãi, đóng gói chia chọn, thông quan hải quan và giao hàng điểm cuối toàn quốc.",
    );
  }, []);

  const isHashHref = ABOUT_TARGET_HREF.startsWith("#");

  return (
    <article className="pb-20">
      <section className="relative flex min-h-[200px] w-full items-center overflow-hidden bg-muted sm:min-h-[260px] lg:min-h-[300px] xl:min-h-[320px]">
        <img
          src="/images/services-hero.png"
          alt="Dịch vụ VietCargo"
          className="absolute inset-0 h-full w-full object-cover object-center"
          loading="eager"
          draggable={false}
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/30"
          aria-hidden="true"
        />
        <div className="relative z-10 mx-auto w-full max-w-[1680px] px-4 py-12 sm:px-6 lg:px-10 xl:px-14">
          <div className="max-w-3xl space-y-4">
            <span className="block h-1.5 w-14 rounded-full bg-primary" aria-hidden="true" />
            <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-5xl">
              Dịch vụ
            </h1>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1680px] px-4 py-5 sm:px-6 lg:px-10 xl:px-14">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">
            Trang chủ
          </Link>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span className="font-medium text-primary">Dịch vụ</span>
        </nav>
      </div>

      <section className="relative flex min-h-[420px] w-full items-end overflow-hidden bg-muted sm:min-h-[500px] lg:min-h-[560px]">
        {!bannerUnavailable && (
          <img
            src="/images/services-overview-banner.png"
            alt="Hệ sinh thái dịch vụ VietCargo"
            onError={() => setBannerUnavailable(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
            loading="eager"
            draggable={false}
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 to-black/20"
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto w-full max-w-[1480px] px-4 pb-10 pt-24 sm:px-6 sm:pb-12 lg:px-10 lg:pb-14 xl:px-14">
          <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-12">
            <div className="space-y-5">
              <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[44px]">
                Dịch vụ của chúng tôi
              </h2>
              <p className="max-w-xl text-sm italic leading-relaxed text-white/90 sm:text-base">
                &ldquo;Hệ sinh thái kết nối người bán, người mua, nhà cung cấp, nhà sản xuất... xây dựng chuỗi cung ứng hoàn chỉnh và đa dạng&rdquo;
              </p>
              <div className="pt-1">
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="h-12 rounded-full border-white/80 bg-transparent px-7 text-base text-white hover:bg-white hover:text-black"
                >
                  {isHashHref ? (
                    <a href={ABOUT_TARGET_HREF}>
                      <span>Tìm hiểu thêm VietCargo</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : (
                    <Link to={ABOUT_TARGET_HREF}>
                      <span>Tìm hiểu thêm VietCargo</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 sm:gap-5">
              {OVERVIEW_METRICS.map((metric) => {
                const Icon = metric.icon;
                return (
                  <div key={metric.id} className="space-y-2">
                    <Icon className="h-9 w-9 text-white" strokeWidth={1.6} aria-hidden="true" />
                    <p className="text-lg font-bold tracking-tight text-white sm:text-xl">
                      {metric.value}
                    </p>
                    <p className="text-xs leading-relaxed text-white/85 sm:text-sm">
                      {metric.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section
        id="dich-vu-van-tai"
        className="mx-auto w-full max-w-[1480px] space-y-10 px-4 pt-16 sm:px-6 lg:px-10 lg:pt-20 xl:px-14"
      >
        <div className="mx-auto flex max-w-4xl flex-col items-center space-y-3 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Dịch vụ vận tải
          </h2>
          <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
          <p className="pt-1 text-sm leading-relaxed text-muted-foreground sm:text-base">
            Sở hữu hệ thống hơn 5.000 xe tải &amp; container cùng mạng lưới đường sắt, đường biển và đường hàng không kết nối 34/34 tỉnh thành và xuyên biên giới.
          </p>
        </div>

        <ServiceCardSlider items={TRANSPORT_SERVICE_CARDS} />
      </section>

      <section
        id="dich-vu-kho-van"
        className="mt-16 w-full border-t bg-muted/30 py-16 lg:mt-20 lg:py-20"
      >
        <div className="mx-auto w-full max-w-[1480px] space-y-10 px-4 sm:px-6 lg:px-10 xl:px-14">
          <div className="mx-auto flex max-w-4xl flex-col items-center space-y-3 text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Dịch vụ kho vận &amp; Hỗ trợ
            </h2>
            <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
            <p className="pt-1 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Chuỗi giải pháp hoàn chỉnh từ thông quan hải quan, lưu trữ kho bãi, đóng gói chia chọn đến giao hàng điểm cuối tận tay người nhận.
            </p>
          </div>

          <ServiceCardSlider items={SUPPORT_SERVICE_CARDS} />
        </div>
      </section>
    </article>
  );
}