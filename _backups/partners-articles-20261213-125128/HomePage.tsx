import {
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ContactRound,
  Globe,
  Headphones,
  ImageIcon,
  MapPin,
  Package,
  PackageCheck,
  PackagePlus,
  Search,
  ShieldCheck,
  Truck,
  Warehouse,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";

interface HeroSlide {
  badge: string;
  title: string;
  subtitle: string;
  imageSlotLabel: string;
  imageSrc: string;
  imageAlt: string;
  primaryCtaLabel: string;
  primaryCtaTo: string;
  secondaryCtaLabel: string;
  secondaryCtaTo: string;
}

interface StatItem {
  value: string;
  unit: string;
  description: string;
}

interface NewsArticle {
  id: string;
  title: string;
  date: string;
  category: string;
  imageSlotLabel: string;
  summary: string;
  content: string[];
  featured?: boolean;
}

const STATS: StatItem[] = [
  {
    value: "2.500+",
    unit: "Bưu cục",
    description: "Mạng lưới điểm gửi và nhận hàng phủ rộng toàn quốc",
  },
  {
    value: "+20.000",
    unit: "Nhân sự & Tài xế",
    description: "Đội ngũ giao nhận chuyên nghiệp, vận hành liên tục mỗi ngày",
  },
  {
    value: "34/34",
    unit: "Tỉnh thành phố",
    description: "Kết nối tuyến vận tải Bắc – Trung – Nam thông suốt",
  },
  {
    value: "99,4%",
    unit: "Giao đúng hẹn",
    description: "Kiểm soát hành trình bằng mã vạch và định vị theo thời gian thực",
  },
  {
    value: "24/7",
    unit: "Tra cứu trực tuyến",
    description: "Cập nhật trạng thái vận đơn và đối soát COD minh bạch",
  },
];

const PARTNERS = [
  { name: "Đối tác 01", slotLabel: "Khung logo đối tác 1" },
  { name: "Đối tác 02", slotLabel: "Khung logo đối tác 2" },
  { name: "Đối tác 03", slotLabel: "Khung logo đối tác 3" },
  { name: "Đối tác 04", slotLabel: "Khung logo đối tác 4" },
  { name: "Đối tác 05", slotLabel: "Khung logo đối tác 5" },
  { name: "Đối tác 06", slotLabel: "Khung logo đối tác 6" },
];

const NEWS_ARTICLES: NewsArticle[] = [
  {
    id: "news-1",
    featured: true,
    category: "Hợp tác & Hạ tầng",
    imageSlotLabel: "Khung ảnh bài viết nổi bật (16:9)",
    title: "VietCargo mở rộng trục vận tải liên vùng và trung tâm khai thác tự động",
    date: "08 - 12 - 2026",
    summary:
      "Nâng cấp năng lực trung chuyển tại Hà Nội, Đà Nẵng, TP. Hồ Chí Minh và Cần Thơ giúp rút ngắn thời gian toàn trình đơn hàng liên tỉnh.",
    content: [
      "Hệ thống trung tâm khai thác mới của VietCargo được tích hợp quy trình quét mã vạch tự động theo từng kiện hàng, giảm thời gian phân tuyến tại kho xuống dưới 30 phút.",
      "Khách hàng cá nhân và doanh nghiệp có thể theo dõi từng mốc nhập kho, xuất tuyến và giao hàng trực tiếp trên cổng tra cứu vận đơn theo thời gian thực.",
    ],
  },
  {
    id: "news-2",
    category: "Doanh nghiệp",
    imageSlotLabel: "Khung ảnh tin tức 1 (16:10)",
    title: "VietCargo tối ưu biểu cước chuyển phát thương mại điện tử toàn quốc",
    date: "02 - 12 - 2026",
    summary:
      "Áp dụng công thức tính trọng lượng quy đổi minh bạch và hỗ trợ ước tính cước tức thì trước khi tạo yêu cầu gửi hàng.",
    content: [
      "Người gửi có thể sử dụng công cụ Ước tính cước ngay trên cổng khách hàng để kiểm tra chi tiết cước chính, phụ phí, dịch vụ cộng thêm và VAT trước khi xác nhận đơn.",
    ],
  },
  {
    id: "news-3",
    category: "Công nghệ",
    imageSlotLabel: "Khung ảnh tin tức 2 (16:10)",
    title: "Đồng bộ hành trình giao nhận theo thời gian thực giữa tài xế và khách hàng",
    date: "25 - 11 - 2026",
    summary:
      "Mọi thao tác lấy hàng, trung chuyển và giao thành công đều được cập nhật tức thì lên hệ thống tra cứu công khai.",
    content: [
      "Ứng dụng VietCargo Driver kết nối trực tiếp với hệ thống quản lý vận đơn trung tâm, giúp người gửi và người nhận nắm bắt chính xác thời điểm bưu tá đến lấy và phát hàng.",
    ],
  },
  {
    id: "news-4",
    category: "Vận tải",
    imageSlotLabel: "Khung ảnh tin tức 3 (16:10)",
    title: "Vận tải đường bộ: Giải pháp kết nối hàng hóa linh hoạt theo tuyến cố định",
    date: "18 - 11 - 2026",
    summary:
      "Đội xe tải trọng đa dạng từ xe van nội đô đến xe container đường dài đáp ứng nhu cầu gửi hàng lẻ lẫn hàng nguyên chuyến.",
    content: [
      "Các tuyến xe xuất bến cố định mỗi ngày giúp ổn định lịch trình giao nhận giữa các khu công nghiệp, đô thị lớn và mạng lưới bưu cục tuyến huyện.",
    ],
  },
  {
    id: "news-5",
    category: "Dịch vụ",
    imageSlotLabel: "Khung ảnh tin tức 4 (16:10)",
    title: "Mở rộng điểm gửi hàng tại quầy và dịch vụ lấy hàng tận nơi theo khung giờ",
    date: "10 - 11 - 2026",
    summary:
      "Khách hàng dễ dàng tìm bưu cục gần nhất trên bản đồ hoặc đặt lịch tài xế đến lấy hàng trực tiếp từ sổ địa chỉ đã lưu.",
    content: [
      "Tính năng Tìm bưu cục cho phép lọc theo tỉnh/thành phố, quận/huyện và trạng thái nhận hàng tại quầy để chủ động sắp xếp thời gian gửi hàng.",
    ],
  },
];

function ImagePlaceholder({
  label,
  hint,
  className = "",
}: {
  label: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed border-border bg-muted/60 p-4 text-center text-muted-foreground ${className}`}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full border bg-background">
        <ImageIcon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-foreground/80">{label}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function HomePage() {
  const [trackingCode, setTrackingCode] = useState("");
  const [trackingError, setTrackingError] = useState("");
  const [activeSlide, setActiveSlide] = useState(0);
  const [isSliderPaused, setIsSliderPaused] = useState(false);
  const [statOffset, setStatOffset] = useState(0);
  const [partnerOffset, setPartnerOffset] = useState(0);
  const [showcaseTab, setShowcaseTab] = useState<"services" | "network">("services");
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);

  const isAuthenticated = useCustomerAuthStore((state) => state.isAuthenticated);
  const navigate = useNavigate();

  const heroSlides: HeroSlide[] = [
    {
      badge: "Dịch vụ chuyển phát & vận tải trong nước",
      title: "Gửi hàng thuận tiện, theo dõi hành trình dễ dàng",
      subtitle:
        "Tra cứu vận đơn, tìm bưu cục, ước tính cước phí và đặt lịch lấy hàng tận nơi trên một nền tảng duy nhất.",
      imageSlotLabel: "Khung ảnh Banner 1 — Đội xe vận tải VietCargo",
      imageSrc: "/images/hero-fleet.png",
      imageAlt: "Đội xe vận tải VietCargo chuyên nghiệp",
      primaryCtaLabel: "Tạo yêu cầu gửi hàng",
      primaryCtaTo: isAuthenticated ? "/customer/pickup-create" : "/login",
      secondaryCtaLabel: "Ước tính cước phí",
      secondaryCtaTo: "/rate-calculator",
    },
    {
      badge: "Giao nhận chuyên nghiệp & thu hộ COD",
      title: "Kết nối hàng hóa thông suốt khắp 34 tỉnh thành",
      subtitle:
        "Kiểm soát từng mốc nhập kho, trung chuyển và phát hàng theo thời gian thực với biểu cước minh bạch.",
      imageSlotLabel: "Khung ảnh Banner 2 — Trung tâm khai thác & kho bãi",
      imageSrc: "/images/hero-warehouse.png",
      imageAlt: "Trung tâm khai thác và kho bãi VietCargo",
      primaryCtaLabel: "Tra cứu vận đơn",
      primaryCtaTo: "/tracking",
      secondaryCtaLabel: "Lịch sử vận đơn",
      secondaryCtaTo: isAuthenticated ? "/customer/shipments" : "/login",
    },
    {
      badge: "Mạng lưới hơn 2.500 bưu cục toàn quốc",
      title: "Chủ động gửi tại quầy hoặc hẹn tài xế đến lấy",
      subtitle:
        "Tìm điểm giao dịch gần nhất trên bản đồ và quản lý sổ địa chỉ gửi nhận nhanh chóng.",
      imageSlotLabel: "Khung ảnh Banner 3 — Mạng lưới bưu cục & giao hàng",
      imageSrc: "/images/hero-network.png",
      imageAlt: "Mạng lưới bưu cục và giao hàng VietCargo",
      primaryCtaLabel: "Tìm bưu cục",
      primaryCtaTo: "/branches",
      secondaryCtaLabel: "Sổ địa chỉ",
      secondaryCtaTo: isAuthenticated ? "/customer/address-book" : "/login",
    },
  ];

  useEffect(() => {
    if (isSliderPaused) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % heroSlides.length);
    }, 6000);

    return () => window.clearInterval(timer);
  }, [heroSlides.length, isSliderPaused]);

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

  const currentSlide = heroSlides[activeSlide];

  const visibleStats = Array.from({ length: 3 }, (_, idx) => {
    return STATS[(statOffset + idx) % STATS.length];
  });

  const visiblePartners = Array.from({ length: 5 }, (_, idx) => {
    return PARTNERS[(partnerOffset + idx) % PARTNERS.length];
  });

  const featuredNews = NEWS_ARTICLES.find((item) => item.featured) ?? NEWS_ARTICLES[0];
  const secondaryNews = NEWS_ARTICLES.filter((item) => item.id !== featuredNews.id);

  return (
    <div className="space-y-20 pb-12 sm:space-y-24">
      <section
        aria-label="Banner giới thiệu và tra cứu vận đơn"
        className="w-full border-b bg-muted/30"
        onMouseEnter={() => setIsSliderPaused(true)}
        onMouseLeave={() => setIsSliderPaused(false)}
      >
        <div className="mx-auto w-full max-w-[1680px] px-4 py-10 sm:px-6 sm:py-14 lg:px-10 lg:py-16 xl:px-14">
          <div className="grid items-stretch gap-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(380px,0.75fr)] xl:gap-12">
            <div className="flex flex-col justify-between gap-8">
              <div className="space-y-5">
                <Badge variant="outline" className="gap-2 px-3.5 py-1.5 text-sm font-medium">
                  <Truck className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>{currentSlide.badge}</span>
                </Badge>

                <h1 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                  {currentSlide.title}
                </h1>

                <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg lg:text-xl">
                  {currentSlide.subtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-2">
                  <Button asChild size="lg" className="h-12 px-6 text-base">
                    <Link to={currentSlide.primaryCtaTo}>
                      <PackagePlus className="h-5 w-5" aria-hidden="true" />
                      <span>{currentSlide.primaryCtaLabel}</span>
                      <ArrowRight className="h-5 w-5" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg" className="h-12 px-6 text-base">
                    <Link to={currentSlide.secondaryCtaTo}>
                      <span>{currentSlide.secondaryCtaLabel}</span>
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="space-y-4">
                <div className="aspect-[21/9] w-full overflow-hidden rounded-xl border bg-muted/30 shadow-sm">
                  <img
                    key={currentSlide.imageSrc}
                    src={currentSlide.imageSrc}
                    alt={currentSlide.imageAlt}
                    className="block h-full w-full object-cover object-left"
                    loading="eager"
                    draggable={false}
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm text-muted-foreground">
                    Banner {activeSlide + 1} / {heroSlides.length}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() =>
                        setActiveSlide(
                          (prev) => (prev - 1 + heroSlides.length) % heroSlides.length,
                        )
                      }
                      aria-label="Slide trước"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <div className="flex items-center gap-1.5" role="tablist" aria-label="Chọn banner">
                      {heroSlides.map((slide, index) => (
                        <button
                          key={slide.title}
                          type="button"
                          role="tab"
                          aria-selected={activeSlide === index}
                          aria-label={`Banner ${index + 1}`}
                          onClick={() => setActiveSlide(index)}
                          className={`h-2.5 rounded-full transition-all ${
                            activeSlide === index
                              ? "w-8 bg-primary"
                              : "w-2.5 bg-border hover:bg-muted-foreground/50"
                          }`}
                        />
                      ))}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() =>
                        setActiveSlide((prev) => (prev + 1) % heroSlides.length)
                      }
                      aria-label="Slide tiếp theo"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <Card className="flex flex-col justify-between shadow-sm">
              <CardContent className="flex h-full flex-col justify-between space-y-6 p-6 sm:p-8">
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2 className="text-2xl font-bold tracking-tight">
                      Tra cứu vận đơn
                    </h2>
                    <p className="text-base text-muted-foreground">
                      Nhập mã vận đơn để xem trạng thái và hành trình giao hàng.
                    </p>
                  </div>

                  <form className="space-y-4" onSubmit={submitTracking} noValidate>
                    <label htmlFor="home-tracking-code" className="sr-only">
                      Mã vận đơn
                    </label>
                    <Input
                      id="home-tracking-code"
                      value={trackingCode}
                      onChange={(event) => setTrackingCode(event.target.value)}
                      placeholder="Nhập mã vận đơn (VD: VC2026120001)"
                      autoComplete="off"
                      className="h-12 text-base"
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
                    <Button type="submit" size="lg" className="h-12 w-full text-base">
                      <Search className="h-5 w-5" aria-hidden="true" />
                      <span>Tra cứu ngay</span>
                    </Button>
                  </form>
                </div>

                <div className="space-y-3 border-t pt-6">
                  <p className="text-sm font-medium text-muted-foreground">
                    Truy cập nhanh dịch vụ
                  </p>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <Link
                      to="/rate-calculator"
                      className="flex flex-col items-center gap-2 rounded-lg border p-3.5 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <Calculator className="h-5 w-5 text-primary" aria-hidden="true" />
                      <span>Ước tính cước</span>
                    </Link>
                    <Link
                      to="/branches"
                      className="flex flex-col items-center gap-2 rounded-lg border p-3.5 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <MapPin className="h-5 w-5 text-primary" aria-hidden="true" />
                      <span>Tìm bưu cục</span>
                    </Link>
                    <Link
                      to={isAuthenticated ? "/customer/shipments" : "/login"}
                      className="flex flex-col items-center gap-2 rounded-lg border p-3.5 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <Package className="h-5 w-5 text-primary" aria-hidden="true" />
                      <span>Lịch sử đơn</span>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="border-t bg-background">
          <div className="mx-auto grid w-full max-w-[1680px] grid-cols-1 divide-y px-4 sm:grid-cols-2 sm:divide-x sm:divide-y-0 sm:px-6 lg:grid-cols-4 lg:px-10 xl:px-14">
            <div className="flex items-center gap-4 py-6 sm:px-6 first:sm:pl-0">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Globe className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-base font-bold sm:text-lg">34/34 tỉnh thành phố</p>
                <p className="text-sm text-muted-foreground">Mạng lưới rộng khắp</p>
              </div>
            </div>
            <div className="flex items-center gap-4 py-6 sm:px-6">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Truck className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-base font-bold sm:text-lg">Dịch vụ đa dạng</p>
                <p className="text-sm text-muted-foreground">Chuyển phát, COD & kho vận</p>
              </div>
            </div>
            <div className="flex items-center gap-4 py-6 sm:px-6">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-base font-bold sm:text-lg">Chi phí tối ưu</p>
                <p className="text-sm text-muted-foreground">Cước phí minh bạch, rõ ràng</p>
              </div>
            </div>
            <div className="flex items-center gap-4 py-6 sm:px-6 last:sm:pr-0">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Clock className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-base font-bold sm:text-lg">Nhanh, An Toàn, Tiện Lợi</p>
                <p className="text-sm text-muted-foreground">Theo dõi hành trình 24/7</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="ve-chung-toi"
        className="mx-auto w-full max-w-[1680px] scroll-mt-24 space-y-10 px-4 sm:px-6 lg:px-10 xl:px-14"
      >
        <div className="flex flex-col items-center space-y-3 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Về chúng tôi
          </h2>
          <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
        </div>

        <div className="flex items-center gap-3 sm:gap-6">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Số liệu trước"
            onClick={() =>
              setStatOffset((prev) => (prev - 1 + STATS.length) % STATS.length)
            }
            className="h-11 w-11 shrink-0 rounded-full"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </Button>

          <div className="grid flex-1 gap-6 md:grid-cols-3">
            {visibleStats.map((stat) => (
              <Card key={stat.unit} className="relative overflow-hidden">
                <CardContent className="space-y-3 p-7 sm:p-8">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="text-4xl font-extrabold tracking-tight text-primary sm:text-5xl">
                      {stat.value}
                    </span>
                    <span className="text-lg font-bold text-foreground sm:text-xl">
                      {stat.unit}
                    </span>
                  </div>
                  <p className="text-base leading-relaxed text-muted-foreground">
                    {stat.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Số liệu tiếp theo"
            onClick={() => setStatOffset((prev) => (prev + 1) % STATS.length)}
            className="h-11 w-11 shrink-0 rounded-full"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      </section>

      <section
        id="dich-vu"
        className="mx-auto w-full max-w-[1680px] scroll-mt-24 space-y-8 px-4 sm:px-6 lg:px-10 xl:px-14"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-1 overflow-hidden rounded-xl border sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setShowcaseTab("network")}
            className={`flex items-center justify-between gap-4 px-7 py-6 text-left transition-colors ${
              showcaseTab === "network"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-foreground hover:bg-accent"
            }`}
          >
            <span className="text-base font-bold leading-snug sm:text-lg">
              Tra cứu mạng lưới vận chuyển →
            </span>
            <Search className="h-7 w-7 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setShowcaseTab("services")}
            className={`flex items-center justify-between gap-4 px-7 py-6 text-left transition-colors ${
              showcaseTab === "services"
                ? "bg-primary text-primary-foreground"
                : "bg-card text-foreground hover:bg-accent"
            }`}
          >
            <span className="text-base font-bold leading-snug sm:text-lg">
              Dịch vụ của chúng tôi →
            </span>
            <Package className="h-7 w-7 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {showcaseTab === "services" ? (
          <div className="space-y-4">
            <div className="w-full overflow-hidden rounded-2xl border bg-muted/30 shadow-sm">
              <img
                src="/images/services-cover.png"
                alt="Dịch vụ vận tải và kho bãi VietCargo"
                className="block h-[160px] w-full object-cover object-left sm:h-[200px] md:h-[240px] lg:h-[290px] xl:h-[320px] 2xl:h-[360px]"
                loading="lazy"
                draggable={false}
              />
            </div>

            <div className="grid divide-y overflow-hidden rounded-2xl border bg-card shadow-sm sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-5">
              <div className="flex flex-col justify-between p-7 transition-colors hover:bg-muted/40">
                <div className="space-y-4">
                  <Truck className="h-10 w-10 text-primary" aria-hidden="true" />
                  <h3 className="text-lg font-bold sm:text-xl">Dịch vụ Vận tải</h3>
                  <ul className="space-y-2.5 text-[15px] text-muted-foreground">
                    <li>
                      <Link to="/rate-calculator" className="hover:text-foreground">
                        • Chuyển phát nhanh liên tỉnh
                      </Link>
                    </li>
                    <li>
                      <Link to="/services/van-tai-duong-bo" className="hover:text-foreground">
                        • Vận tải đường bộ tuyến cố định
                      </Link>
                    </li>
                    <li>
                      <Link to="/rate-calculator" className="hover:text-foreground">
                        • Bảng giá cước minh bạch
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="flex flex-col justify-between p-7 transition-colors hover:bg-muted/40">
                <div className="space-y-4">
                  <PackagePlus className="h-10 w-10 text-primary" aria-hidden="true" />
                  <h3 className="text-lg font-bold sm:text-xl">Lấy hàng tận nơi</h3>
                  <ul className="space-y-2.5 text-[15px] text-muted-foreground">
                    <li>
                      <Link
                        to={isAuthenticated ? "/customer/pickup-create" : "/login"}
                        className="hover:text-foreground"
                      >
                        • Đặt lịch tài xế đến lấy
                      </Link>
                    </li>
                    <li>
                      <Link
                        to={isAuthenticated ? "/customer/address-book" : "/login"}
                        className="hover:text-foreground"
                      >
                        • Quản lý sổ địa chỉ gửi/nhận
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="flex flex-col justify-between p-7 transition-colors hover:bg-muted/40">
                <div className="space-y-4">
                  <Warehouse className="h-10 w-10 text-primary" aria-hidden="true" />
                  <h3 className="text-lg font-bold sm:text-xl">Mạng lưới Bưu cục</h3>
                  <ul className="space-y-2.5 text-[15px] text-muted-foreground">
                    <li>
                      <Link to="/branches" className="hover:text-foreground">
                        • Tra cứu bưu cục theo khu vực
                      </Link>
                    </li>
                    <li>
                      <Link to="/branches" className="hover:text-foreground">
                        • Điểm tiếp nhận hàng tại quầy
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="flex flex-col justify-between p-7 transition-colors hover:bg-muted/40">
                <div className="space-y-4">
                  <PackageCheck className="h-10 w-10 text-primary" aria-hidden="true" />
                  <h3 className="text-lg font-bold sm:text-xl">Giám sát Hành trình</h3>
                  <ul className="space-y-2.5 text-[15px] text-muted-foreground">
                    <li>
                      <Link to="/tracking" className="hover:text-foreground">
                        • Tra cứu đa mã vận đơn
                      </Link>
                    </li>
                    <li>
                      <Link
                        to={isAuthenticated ? "/customer/shipments" : "/login"}
                        className="hover:text-foreground"
                      >
                        • Lịch sử vận đơn & đối soát
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="flex flex-col justify-between p-7 transition-colors hover:bg-muted/40">
                <div className="space-y-4">
                  <Building2 className="h-10 w-10 text-primary" aria-hidden="true" />
                  <h3 className="text-lg font-bold sm:text-xl">Giao hàng điểm cuối</h3>
                  <ul className="space-y-2.5 text-[15px] text-muted-foreground">
                    <li>
                      <Link to="/rate-calculator" className="hover:text-foreground">
                        • Giao hàng thu hộ COD
                      </Link>
                    </li>
                    <li>
                      <Link to="/tracking" className="hover:text-foreground">
                        • Xác nhận biên lai giao nhận
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <NetworkQuickCard
              to="/tracking"
              icon={PackageCheck}
              title="Tra cứu vận đơn"
              description="Xem trạng thái hiện tại và từng mốc hành trình của kiện hàng."
            />
            <NetworkQuickCard
              to="/rate-calculator"
              icon={Calculator}
              title="Ước tính cước phí"
              description="Tính cước vận chuyển chi tiết theo tuyến, trọng lượng và kích thước."
            />
            <NetworkQuickCard
              to="/branches"
              icon={MapPin}
              title="Tìm bưu cục"
              description="Xem vị trí bưu cục VietCargo trên bản đồ và giờ phục vụ."
            />
            <NetworkQuickCard
              to={isAuthenticated ? "/customer/pickup-create" : "/login"}
              icon={PackagePlus}
              title="Tạo yêu cầu gửi hàng"
              description="Gửi yêu cầu tài xế đến lấy hàng hoặc đăng ký gửi tại quầy."
            />
            <NetworkQuickCard
              to={isAuthenticated ? "/customer/shipments" : "/login"}
              icon={Package}
              title="Lịch sử vận đơn"
              description="Quản lý danh sách vận đơn và yêu cầu lấy hàng đã tạo."
            />
            <NetworkQuickCard
              to={isAuthenticated ? "/customer/address-book" : "/login"}
              icon={ContactRound}
              title="Sổ địa chỉ"
              description="Lưu sẵn địa chỉ người gửi và người nhận để tạo đơn nhanh hơn."
            />
          </div>
        )}

        <div className="flex justify-center pt-2">
          <Button asChild size="lg" className="h-12 rounded-full px-8 text-base">
            <Link to="/rate-calculator">
              <span>Tất cả dịch vụ</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1680px] space-y-10 px-4 sm:px-6 lg:px-10 xl:px-14">
        <div className="flex flex-col items-center space-y-3 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Đối tác chiến lược
          </h2>
          <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Đối tác trước"
            onClick={() =>
              setPartnerOffset(
                (prev) => (prev - 1 + PARTNERS.length) % PARTNERS.length,
              )
            }
            className="h-11 w-11 shrink-0 rounded-full"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </Button>

          <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {visiblePartners.map((partner) => (
              <div
                key={partner.name}
                className="flex h-28 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-border bg-muted/40 px-4 text-center"
              >
                <ImageIcon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                <span className="text-sm font-semibold text-foreground/80">
                  {partner.slotLabel}
                </span>
              </div>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Đối tác tiếp theo"
            onClick={() =>
              setPartnerOffset((prev) => (prev + 1) % PARTNERS.length)
            }
            className="h-11 w-11 shrink-0 rounded-full"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      </section>

      <section
        id="tin-tuc"
        className="mx-auto w-full max-w-[1680px] scroll-mt-24 space-y-10 px-4 sm:px-6 lg:px-10 xl:px-14"
      >
        <div className="flex flex-col items-center space-y-3 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Tin tức & Sự kiện
          </h2>
          <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <Card className="group flex flex-col overflow-hidden">
            <ImagePlaceholder
              label={featuredNews.imageSlotLabel}
              hint="Gắn ảnh bài viết nổi bật tại đây"
              className="aspect-video w-full rounded-none border-x-0 border-t-0"
            />
            <CardContent className="flex flex-1 flex-col justify-between space-y-5 p-6 sm:p-8">
              <div className="space-y-3">
                <Badge variant="secondary">{featuredNews.category}</Badge>
                <h3 className="text-xl font-bold leading-snug sm:text-2xl">
                  {featuredNews.title}
                </h3>
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  <span>{featuredNews.date}</span>
                </p>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {featuredNews.summary}
                </p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedArticle(featuredNews)}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                >
                  <span>Chi tiết</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-5 sm:grid-cols-2">
            {secondaryNews.map((article) => (
              <Card
                key={article.id}
                className="group flex flex-col justify-between overflow-hidden"
              >
                <div>
                  <ImagePlaceholder
                    label={article.imageSlotLabel}
                    className="aspect-[16/9] w-full rounded-none border-x-0 border-t-0"
                  />
                  <div className="space-y-2 p-5 pb-3">
                    <h3 className="line-clamp-2 text-base font-bold leading-snug sm:text-lg">
                      {article.title}
                    </h3>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{article.date}</span>
                    </p>
                    <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                      {article.summary}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end px-5 pb-4 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedArticle(article)}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                  >
                    <span>Chi tiết</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>

        <div className="flex justify-center pt-2">
          <Button
            type="button"
            size="lg"
            onClick={() => setSelectedArticle(featuredNews)}
            className="h-12 rounded-full px-8 text-base"
          >
            <span>Tìm hiểu thêm</span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1680px] px-4 sm:px-6 lg:px-10 xl:px-14">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border bg-muted/40 p-8 sm:p-10 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Sẵn sàng gửi hàng cùng VietCargo</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Tạo yêu cầu lấy hàng hoặc ước tính cước phí ngay hôm nay
            </h2>
            <p className="text-base text-muted-foreground">
              Hỗ trợ khách hàng cá nhân và doanh nghiệp 24/7 với hệ thống theo dõi minh bạch.
            </p>
          </div>
          <div className="flex flex-wrap gap-3.5">
            <Button asChild size="lg" className="h-12 px-6 text-base">
              <Link to={isAuthenticated ? "/customer/pickup-create" : "/login"}>
                <PackagePlus className="h-5 w-5" aria-hidden="true" />
                <span>Tạo yêu cầu gửi hàng</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-12 px-6 text-base">
              <Link to="/branches">
                <Headphones className="h-5 w-5" aria-hidden="true" />
                <span>Tìm bưu cục gần nhất</span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <Dialog
        open={selectedArticle !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedArticle(null);
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl leading-snug">
              {selectedArticle?.title}
            </DialogTitle>
            <DialogDescription className="text-sm">
              {selectedArticle?.category} · Cập nhật ngày {selectedArticle?.date}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-base leading-relaxed text-muted-foreground">
            {selectedArticle?.content.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NetworkQuickCard({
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
      className="group min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Card className="h-full transition-colors group-hover:border-primary/50 group-hover:bg-muted/30">
        <CardContent className="flex h-full items-start gap-4 p-6">
          <span className="rounded-lg bg-primary/10 p-3 text-primary">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="min-w-0 space-y-1.5">
            <span className="block text-lg font-bold">{title}</span>
            <span className="block text-base text-muted-foreground">
              {description}
            </span>
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}