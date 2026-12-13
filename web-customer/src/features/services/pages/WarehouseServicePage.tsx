import { ArrowRight, ChevronRight, ImageIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ServiceCardSlider } from "@/features/services/components/ServiceCardSlider";
import { RELATED_SERVICES } from "@/features/services/data/servicesData";
import {
  formatDateVi,
  formatVnd,
  formatWeightRangeKg,
  WAREHOUSE_PRICING_META,
  WAREHOUSE_PRICING_NOTES,
  WAREHOUSE_PRICING_TARIFFS,
  WAREHOUSE_ZONE_DESCRIPTIONS,
} from "@/features/services/data/warehousePricingData";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const WAREHOUSE_HIGHLIGHTS: string[] = [
  "Mạng lưới kho bãi phủ khắp 34/34 tỉnh thành",
  "Trung tâm phân phối tại Hà Nội, Đà Nẵng, TP. Hồ Chí Minh và Cần Thơ",
  "Vị trí đắc địa, thuận tiện kết nối các tuyến vận tải đa phương thức",
  "Công nghệ quản lý kho hiện đại (WMS) theo mã vạch thời gian thực",
  "Hệ thống PCCC đạt chuẩn, giá kệ chịu tải trọng lớn, độ bền cao",
];

// ---------------------------------------------------------------------------
// WarehouseImageSlot
// Input: duong dan anh tuy chon + ten file & kich thuoc chuan cho designer
// Output: hien anh that neu ton tai, fallback ve khung net dut ghi ro ten & size
// ---------------------------------------------------------------------------

function WarehouseImageSlot({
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
// WarehouseServicePage
// Output: trang /services/kho-bai (Hero, 2 khung anh cho design, Bang gia tam, CTA)
// ---------------------------------------------------------------------------

export function WarehouseServicePage() {
  const [ctaBannerFailed, setCtaBannerFailed] = useState(false);

  useEffect(() => {
    document.title = "Dịch vụ kho bãi & lưu trữ | VietCargo";
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement("meta");
      metaDesc.setAttribute("name", "description");
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute(
      "content",
      "Hệ thống kho tiêu chuẩn tại các trung tâm kinh tế lớn, quản lý nhập xuất tồn theo mã vạch thời gian thực và bảng giá vận chuyển tham khảo.",
    );
  }, []);

  const relatedServices = RELATED_SERVICES.filter((item) => item.slug !== "kho-bai");

  return (
    <article className="pb-20">
      <section className="relative flex min-h-[200px] w-full items-center overflow-hidden bg-muted sm:min-h-[260px] lg:min-h-[300px] xl:min-h-[320px]">
        <img
          src="/images/warehouse-hero.png"
          alt="Dịch vụ kho bãi VietCargo"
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
              Kho bãi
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
          <span className="font-medium text-primary">Kho bãi</span>
        </nav>
      </div>

      <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:pb-20 lg:pt-12">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
          <div className="relative pb-6 sm:pb-14 sm:pr-10">
            <WarehouseImageSlot
              src="/images/services/warehouse-main.jpg"
              alt="Hệ thống kệ kho tiêu chuẩn VietCargo"
              title="Ảnh chính — Hệ thống kệ kho & lưu trữ"
              filename="warehouse-main.png"
              dimensions="1152 × 864 px (Tỷ lệ 4:3)"
              className="aspect-[4/3] w-full rounded-2xl shadow-sm"
            />
            <div className="mt-4 sm:absolute sm:bottom-0 sm:right-0 sm:mt-0 sm:w-56 md:w-64">
              <WarehouseImageSlot
                src="/images/services/warehouse-inset.jpg"
                alt="Xe nâng và khu vực xuất nhập kho VietCargo"
                title="Ảnh phụ — Xe nâng & xuất nhập kho"
                filename="warehouse-inset.png"
                dimensions="1024 × 1024 px (Tỷ lệ 1:1)"
                className="aspect-square w-full rounded-xl border-4 border-background shadow-md"
              />
            </div>
          </div>

          <div className="space-y-6">
            <div className="space-y-3">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Dịch vụ kho bãi
              </h2>
              <p className="text-base leading-relaxed text-muted-foreground">
                Hệ thống kho phân phối hiện đại giúp doanh nghiệp tiết kiệm thời gian lưu kho, bảo quản hàng hóa an toàn và thúc đẩy hoạt động kinh doanh phát triển bền vững.
              </p>
            </div>

            <ul className="space-y-3 text-base leading-relaxed text-muted-foreground">
              {WAREHOUSE_HIGHLIGHTS.map((item) => (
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

      <section id="bang-gia" className="w-full border-y bg-muted/30 py-16 lg:py-20">
        <div className="mx-auto w-full max-w-6xl space-y-8 px-4 sm:px-6">
          <div className="flex flex-col items-center space-y-3 text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Bảng giá
            </h2>
            <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
          </div>

          <Card className="overflow-hidden">
            <CardContent className="space-y-6 p-5 sm:p-8">
              <div className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="space-y-1.5">
                  <span className="inline-flex w-fit items-center rounded-full border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                    {WAREHOUSE_PRICING_META.sourceLabel}
                  </span>
                  <h3 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                    {WAREHOUSE_PRICING_META.title}
                  </h3>
                  <p className="text-sm italic text-muted-foreground">
                    {WAREHOUSE_PRICING_META.subtitle}
                  </p>
                </div>

                <Button asChild variant="outline" size="default" className="w-fit rounded-full px-6">
                  <Link to="/rate-calculator">
                    <span>Ước tính cước chi tiết</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <Table className="min-w-[820px]">
                  <TableHeader>
                    <TableRow className="bg-muted/60 hover:bg-muted/60">
                      <TableHead className="w-14 text-center font-semibold">STT</TableHead>
                      <TableHead className="font-semibold">Gói dịch vụ</TableHead>
                      <TableHead className="font-semibold">Phạm vi tuyến</TableHead>
                      <TableHead className="text-center font-semibold">Khung tải trọng</TableHead>
                      <TableHead className="text-right font-semibold">Giá cơ bản</TableHead>
                      <TableHead className="text-center font-semibold">Bước KL</TableHead>
                      <TableHead className="text-right font-semibold">Phụ thu/bước</TableHead>
                      <TableHead className="text-center font-semibold">Hiệu lực từ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {WAREHOUSE_PRICING_TARIFFS.map((row, index) => (
                      <TableRow key={row.id} className={index % 2 === 1 ? "bg-muted/20" : undefined}>
                        <TableCell className="text-center font-medium text-muted-foreground">
                          {index + 1}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          {row.serviceLabel}
                        </TableCell>
                        <TableCell>{row.zoneLabel}</TableCell>
                        <TableCell className="text-center tabular-nums">
                          {formatWeightRangeKg(row.minWeightGram, row.maxWeightGram)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-foreground">
                          {formatVnd(row.basePriceVnd)}
                        </TableCell>
                        <TableCell className="text-center tabular-nums">
                          {row.stepWeightGram} g
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatVnd(row.stepPriceVnd)}
                        </TableCell>
                        <TableCell className="text-center tabular-nums text-muted-foreground">
                          {formatDateVi(row.effectiveFrom)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-3 rounded-xl border bg-muted/30 p-5 text-sm leading-relaxed text-muted-foreground">
                <p className="font-semibold italic text-foreground">Ghi chú:</p>
                <ul className="space-y-1.5">
                  {WAREHOUSE_PRICING_NOTES.map((note) => (
                    <li key={note} className="flex items-start gap-2">
                      <span aria-hidden="true">-</span>
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>

                <div className="space-y-1.5 pt-2">
                  <p className="font-medium text-foreground">Quy hoạch phân vùng tuyến:</p>
                  <ul className="space-y-1 pl-2">
                    {WAREHOUSE_ZONE_DESCRIPTIONS.map((zone) => (
                      <li key={zone.label} className="flex items-start gap-2">
                        <span aria-hidden="true">+</span>
                        <span>
                          <span className="font-medium text-foreground">{zone.label}:</span>{" "}
                          {zone.description}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 pt-16 sm:px-6 lg:pt-20">
        <div className="relative flex min-h-[250px] items-end justify-center overflow-hidden rounded-2xl border bg-muted shadow-sm sm:min-h-[310px] lg:min-h-[360px]">
          {!ctaBannerFailed && (
            <img
              src="/images/services/warehouse-cta-banner.jpg"
              alt="Chính sách và chiết khấu kho bãi VietCargo"
              onError={() => setCtaBannerFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-center"
              loading="lazy"
              draggable={false}
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15"
            aria-hidden="true"
          />
          <div className="relative z-10 flex flex-col items-center gap-4 px-6 pb-8 pt-20 text-center sm:pb-10">
            <p className="max-w-2xl text-sm font-medium text-white drop-shadow-sm sm:text-base">
              Tham khảo thêm về chính sách lưu kho và mức chiết khấu hấp dẫn nhất dành cho doanh nghiệp
            </p>
            <Button asChild size="lg" className="h-12 rounded-full px-9 text-base shadow-md">
              <Link to="/register">
                <span>Đăng ký ngay</span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1480px] space-y-10 px-4 pt-16 sm:px-6 lg:px-10 lg:pt-20 xl:px-14">
        <div className="flex flex-col items-center space-y-3 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Có thể bạn quan tâm
          </h2>
          <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
        </div>

        <ServiceCardSlider items={relatedServices} resetKey="kho-bai" />
      </section>
    </article>
  );
}