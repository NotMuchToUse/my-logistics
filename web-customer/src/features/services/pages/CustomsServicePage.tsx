import {
  Calculator,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  type LucideIcon,
  Package,
  ShieldCheck,
  Ship,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ServiceCardSlider } from "@/features/services/components/ServiceCardSlider";
import { RELATED_SERVICES } from "@/features/services/data/servicesData";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SERVICE_SLUG = "hai-quan";

const CUSTOMS_HIGHLIGHTS: string[] = [
  "Độ chính xác cao trong rà soát chứng từ và phân loại hàng hóa",
  "Tư vấn và thực hiện mọi thủ tục hải quan xuất nhập khẩu",
  "Thời gian xử lý và thông quan nhanh chóng",
  "Chi phí tối ưu, minh bạch theo từng loại hình tờ khai",
  "Kết nối đồng bộ với hệ thống kho bãi tại Hà Nội, Đà Nẵng, TP. Hồ Chí Minh và Cần Thơ",
];

interface CustomsProcessStep {
  number: number;
  title: string;
  Icon: LucideIcon;
}

const CUSTOMS_PROCESS_STEPS: CustomsProcessStep[] = [
  {
    number: 1,
    title: "Xác định biểu thuế suất hàng hóa",
    Icon: FileSpreadsheet,
  },
  {
    number: 2,
    title: "Khai báo hải quan điện tử",
    Icon: FileText,
  },
  {
    number: 3,
    title: "Xử lý hàng nhập khẩu đặc biệt có yêu cầu giấy phép",
    Icon: ShieldCheck,
  },
  {
    number: 4,
    title: "Tính thuế, tra cứu mã số hàng hóa (HS code), làm C/O...",
    Icon: Calculator,
  },
  {
    number: 5,
    title: "Đóng hàng/rút hàng tại cảng",
    Icon: Package,
  },
  {
    number: 6,
    title: "Giao nhận hàng hóa xuất nhập khẩu",
    Icon: Ship,
  },
];

// ---------------------------------------------------------------------------
// CustomsImageSlot
// Input: duong dan anh tuy chon + ten file & kich thuoc chuan cho designer
// Output: hien anh that neu ton tai, fallback ve khung net dut ghi ro ten & size
// ---------------------------------------------------------------------------

function CustomsImageSlot({
  src,
  alt,
  title,
  filename,
  dimensions,
  className = "",
}: {
  src: string;
  alt: string;
  title: string;
  filename: string;
  dimensions: string;
  className?: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);

  if (imageFailed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed border-border bg-muted/60 p-4 text-center text-muted-foreground ${className}`}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full border bg-background">
          <ImageIcon className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-foreground/85">{title}</p>
        <code className="rounded border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground">
          {filename}
        </code>
        <p className="text-xs text-muted-foreground">{dimensions}</p>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden border bg-muted/30 ${className}`}>
      <img
        src={src}
        alt={alt}
        onError={() => setImageFailed(true)}
        className="block h-full w-full object-cover object-center"
        loading="lazy"
        draggable={false}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// CustomsServicePage
// Output: trang dich vu hai quan (Hero, 2 khung anh, Quy trinh 6 buoc, khung CTA)
// ---------------------------------------------------------------------------

export function CustomsServicePage() {
  const [heroFailed, setHeroFailed] = useState(false);
  const [ctaBannerFailed, setCtaBannerFailed] = useState(false);

  useEffect(() => {
    document.title = "Dịch vụ khai báo hải quan & thông quan | VietCargo";
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement("meta");
      metaDesc.setAttribute("name", "description");
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute(
      "content",
      "Tư vấn biểu thuế, tra cứu mã HS, khai báo hải quan điện tử và xử lý thông quan nhanh chóng cho doanh nghiệp xuất nhập khẩu.",
    );
  }, []);

  const relatedServices = RELATED_SERVICES.filter(
    (item) => item.slug !== SERVICE_SLUG,
  );

  return (
    <article className="pb-20">
      <section className="relative flex min-h-[200px] w-full items-center overflow-hidden bg-muted sm:min-h-[260px] lg:min-h-[300px] xl:min-h-[320px]">
        {!heroFailed && (
          <img
            src="/images/customs-hero.jpg"
            alt="Dịch vụ hải quan VietCargo"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center"
            loading="eager"
            draggable={false}
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/30"
          aria-hidden="true"
        />
        <div className="relative z-10 mx-auto w-full max-w-[1680px] px-4 py-12 sm:px-6 lg:px-10 xl:px-14">
          <div className="max-w-3xl space-y-4">
            <span className="block h-1.5 w-14 rounded-full bg-primary" aria-hidden="true" />
            <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-5xl">
              Hải quan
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
          <Link to="/services" className="hover:text-foreground">
            Dịch vụ
          </Link>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span className="font-medium text-primary">Hải quan</span>
        </nav>
      </div>

      <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:pb-20 lg:pt-12">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
          <div className="relative pb-6 sm:pb-14 sm:pr-10">
            <CustomsImageSlot
              src="/images/services/customs-main.jpg"
              alt="Cảng biển và tàu container làm thủ tục hải quan VietCargo"
              title="Ảnh chính — Cảng biển & tàu container"
              filename="customs-main.png"
              dimensions="1152 × 864 px (Tỷ lệ 4:3)"
              className="aspect-[4/3] w-full rounded-2xl shadow-sm"
            />
            <div className="mt-4 sm:absolute sm:bottom-0 sm:right-0 sm:mt-0 sm:w-56 md:w-64">
              <CustomsImageSlot
                src="/images/services/customs-inset.jpg"
                alt="Bốc dỡ hàng hóa container tại cảng biển"
                title="Ảnh phụ — Bốc dỡ container tại cảng"
                filename="customs-inset.png"
                dimensions="1024 × 1024 px (Tỷ lệ 1:1)"
                className="aspect-square w-full rounded-xl border-4 border-background shadow-md"
              />
            </div>
          </div>

          <div className="space-y-6">
            <div className="space-y-3">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Dịch vụ hải quan
              </h2>
              <span className="block h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
              <p className="pt-1 text-base leading-relaxed text-muted-foreground">
                Với đội ngũ chuyên viên giàu kinh nghiệm và quy trình chuẩn hóa, các thủ tục hải quan được VietCargo xử lý nhanh chóng, chính xác, giúp giảm thiểu tối đa chi phí và thời gian kê khai cho doanh nghiệp.
              </p>
            </div>

            <ul className="space-y-3 text-base leading-relaxed text-muted-foreground">
              {CUSTOMS_HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="font-semibold text-primary" aria-hidden="true">
                    →
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="w-full border-y bg-muted/30 py-16 lg:py-20">
        <div className="mx-auto w-full max-w-6xl space-y-12 px-4 sm:px-6">
          <div className="flex flex-col items-center space-y-3 text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Quy trình
            </h2>
            <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
          </div>

          <ol className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-8 lg:gap-y-10">
            {CUSTOMS_PROCESS_STEPS.map(({ number, title, Icon }) => (
              <li key={number} className="group relative flex h-full pl-4 pt-4">
                <span
                  className="absolute left-0 top-0 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-lg font-bold text-primary shadow-sm transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"
                  aria-hidden="true"
                >
                  {number}
                </span>

                <div className="flex w-full drop-shadow-sm">
                  <div className="flex min-h-[190px] w-full flex-col justify-between gap-6 rounded-xl border bg-card p-6 pr-7 pt-9 transition-colors sm:rounded-r-none sm:border-0 sm:pr-12 sm:[clip-path:polygon(0_0,calc(100%-26px)_0,100%_50%,calc(100%-26px)_100%,0_100%)]">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <h3 className="text-base font-bold leading-snug tracking-tight text-card-foreground sm:text-[17px]">
                      <span className="sr-only">Bước {number}: </span>
                      {title}
                    </h3>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 pt-16 sm:px-6 lg:pt-20">
        {ctaBannerFailed ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-border bg-muted/60 px-6 py-10 text-center sm:min-h-[320px] lg:min-h-[360px]">
            <div className="flex flex-col items-center gap-2 text-muted-foreground">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border bg-background">
                <ImageIcon className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-foreground/85">
                Khung ảnh Banner CTA — Tư vấn &amp; chính sách hải quan
              </p>
              <code className="rounded border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground">
                customs-cta-banner.png
              </code>
              <p className="text-xs text-muted-foreground">
                1200 × 420 px (Tỷ lệ ~2.85:1)
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <p className="max-w-2xl text-sm font-medium text-foreground/85 sm:text-base">
                Tham khảo thêm về chính sách thủ tục hải quan và mức chiết khấu hấp dẫn nhất dành cho doanh nghiệp
              </p>
              <Button asChild size="lg" className="h-12 rounded-full px-9 text-base shadow-sm">
                <Link to="/register">
                  <span>Đăng ký ngay</span>
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="relative flex min-h-[250px] items-end justify-center overflow-hidden rounded-2xl border bg-muted shadow-sm sm:min-h-[310px] lg:min-h-[360px]">
            <img
              src="/images/services/customs-cta-banner.jpg"
              alt="Chính sách hải quan và chiết khấu VietCargo"
              onError={() => setCtaBannerFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-center"
              loading="lazy"
              draggable={false}
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15"
              aria-hidden="true"
            />
            <div className="relative z-10 flex flex-col items-center gap-4 px-6 pb-8 pt-20 text-center sm:pb-10">
              <p className="max-w-2xl text-sm font-medium text-white drop-shadow-sm sm:text-base">
                Tham khảo thêm về chính sách thủ tục hải quan và mức chiết khấu hấp dẫn nhất dành cho doanh nghiệp
              </p>
              <Button asChild size="lg" className="h-12 rounded-full px-9 text-base shadow-md">
                <Link to="/register">
                  <span>Đăng ký ngay</span>
                </Link>
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="mx-auto w-full max-w-[1480px] space-y-10 px-4 pt-16 sm:px-6 lg:px-10 lg:pt-20 xl:px-14">
        <div className="flex flex-col items-center space-y-3 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Có thể bạn quan tâm
          </h2>
          <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
        </div>

        <ServiceCardSlider items={relatedServices} resetKey={SERVICE_SLUG} />
      </section>
    </article>
  );
}