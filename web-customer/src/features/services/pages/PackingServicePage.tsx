import { ChevronRight, ImageIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ServiceCardSlider } from "@/features/services/components/ServiceCardSlider";
import { RELATED_SERVICES } from "@/features/services/data/servicesData";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PACKING_HIGHLIGHTS: string[] = [
  "Chuẩn hóa quy cách đóng gói theo từng nhóm hàng dễ vỡ, điện tử và hàng cồng kềnh",
  "Gia cố bao bì nhiều lớp, đóng kiện gỗ và dán nhãn mã vạch đầy đủ",
  "Phân tuyến và chia chọn tự động theo từng tỉnh/thành, điểm giao",
  "Rút ngắn thời gian trung chuyển và hạn chế tối đa nhầm lẫn, hư hỏng",
];

// ---------------------------------------------------------------------------
// PackingImageSlot
// Input: duong dan anh tuy chon + ten file & kich thuoc chuan cho designer
// Output: hien anh that neu ton tai, fallback ve khung net dut ghi ro ten & size
// ---------------------------------------------------------------------------

function PackingImageSlot({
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
// PackingServicePage
// Output: trang /services/dong-goi-chia-chon (Hero, 2 khung anh, khung CTA)
// ---------------------------------------------------------------------------

export function PackingServicePage() {
  const [heroFailed, setHeroFailed] = useState(false);
  const [ctaBannerFailed, setCtaBannerFailed] = useState(false);

  useEffect(() => {
    document.title = "Dịch vụ đóng gói, dán nhãn & chia chọn đơn hàng | VietCargo";
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement("meta");
      metaDesc.setAttribute("name", "description");
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute(
      "content",
      "Gia cố bao bì, đóng kiện gỗ, dán nhãn mã vạch và phân tuyến chia chọn tự động theo từng điểm giao trên toàn quốc.",
    );
  }, []);

  const relatedServices = RELATED_SERVICES.filter(
    (item) => item.slug !== "dong-goi-chia-chon",
  );

  return (
    <article className="pb-20">
      <section className="relative flex min-h-[200px] w-full items-center overflow-hidden bg-muted sm:min-h-[260px] lg:min-h-[300px] xl:min-h-[320px]">
        {!heroFailed && (
          <img
            src="/images/packing-hero.jpg"
            alt="Dịch vụ đóng gói và chia chọn hàng hóa VietCargo"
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
              Đóng gói &amp; chia chọn hàng hóa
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
          <span className="font-medium text-primary">Đóng gói &amp; chia chọn hàng hóa</span>
        </nav>
      </div>

      <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:pb-20 lg:pt-12">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
          <div className="relative pb-6 sm:pb-14 sm:pr-10">
            <PackingImageSlot
              src="/images/services/packing-main.jpg"
              alt="Dây chuyền đóng gói và chia chọn tự động VietCargo"
              title="Ảnh chính — Dây chuyền chia chọn tự động"
              filename="packing-main.png"
              dimensions="1152 × 864 px (Tỷ lệ 4:3)"
              className="aspect-[4/3] w-full rounded-2xl shadow-sm"
            />
            <div className="mt-4 sm:absolute sm:bottom-0 sm:right-0 sm:mt-0 sm:w-56 md:w-64">
              <PackingImageSlot
                src="/images/services/packing-inset.jpg"
                alt="Đóng gói và gia cố kiện hàng VietCargo"
                title="Ảnh phụ — Đóng gói & gia cố kiện hàng"
                filename="packing-inset.png"
                dimensions="1024 × 1024 px (Tỷ lệ 1:1)"
                className="aspect-square w-full rounded-xl border-4 border-background shadow-md"
              />
            </div>
          </div>

          <div className="space-y-6">
            <div className="space-y-3">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Dịch vụ đóng gói &amp; chia chọn hàng hóa
              </h2>
              <span className="block h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
              <p className="pt-1 text-base leading-relaxed text-muted-foreground">
                Chuẩn hóa quy cách đóng gói theo từng nhóm hàng dễ vỡ, hàng điện tử, hàng cồng kềnh và chia chọn tự động đến từng tuyến giao nhằm rút ngắn thời gian kết nối bưu phẩm.
              </p>
            </div>

            <ul className="space-y-3 text-base leading-relaxed text-muted-foreground">
              {PACKING_HIGHLIGHTS.map((item) => (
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

      <section className="mx-auto w-full max-w-5xl px-4 pb-6 sm:px-6">
        {ctaBannerFailed ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-border bg-muted/60 px-6 py-10 text-center sm:min-h-[320px] lg:min-h-[360px]">
            <div className="flex flex-col items-center gap-2 text-muted-foreground">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border bg-background">
                <ImageIcon className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-foreground/85">
                Khung ảnh Banner CTA — Khu vực đóng gói &amp; chia chọn
              </p>
              <code className="rounded border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground">
                packing-cta-banner.png
              </code>
              <p className="text-xs text-muted-foreground">
                1200 × 420 px (Tỷ lệ ~2.85:1)
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <p className="max-w-2xl text-sm font-medium text-foreground/85 sm:text-base">
                Tham khảo thêm về chính sách đóng gói và mức chiết khấu hấp dẫn nhất dành cho doanh nghiệp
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
              src="/images/services/packing-cta-banner.jpg"
              alt="Chính sách đóng gói và chia chọn hàng hóa VietCargo"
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
                Tham khảo thêm về chính sách đóng gói và mức chiết khấu hấp dẫn nhất dành cho doanh nghiệp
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

        <ServiceCardSlider items={relatedServices} resetKey="dong-goi-chia-chon" />
      </section>
    </article>
  );
}