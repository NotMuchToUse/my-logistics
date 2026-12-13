import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Handshake,
  ImageIcon,
  Package,
  Plane,
  Ship,
  Truck,
  Warehouse,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCustomerAuthStore } from "@/core/stores/useCustomerAuthStore";
import {
  getServiceBySlug,
  RELATED_SERVICES,
  type ServiceCoreValueItem,
  type ServicePackageItem,
  type ServicePillarItem,
} from "@/features/services/data/servicesData";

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

function PackageIcon({ id }: { id: ServicePackageItem["id"] }) {
  if (id === "ftl") {
    return <Truck className="h-6 w-6" aria-hidden="true" />;
  }
  if (id === "ltl") {
    return <Clock className="h-6 w-6" aria-hidden="true" />;
  }
  return <Package className="h-6 w-6" aria-hidden="true" />;
}

function PillarIcon({ id }: { id: ServicePillarItem["id"] }) {
  if (id === "fcl") {
    return <Warehouse className="h-11 w-11 text-primary" aria-hidden="true" />;
  }
  if (id === "bulk") {
    return <Ship className="h-11 w-11 text-primary" aria-hidden="true" />;
  }
  return <Truck className="h-11 w-11 text-primary" aria-hidden="true" />;
}

function CoreValueIcon({ id }: { id: ServiceCoreValueItem["id"] }) {
  if (id === "saving") {
    return <CircleDollarSign className="h-12 w-12 text-primary" aria-hidden="true" />;
  }
  if (id === "convenient") {
    return <Handshake className="h-12 w-12 text-primary" aria-hidden="true" />;
  }
  return <Plane className="h-12 w-12 text-primary" aria-hidden="true" />;
}

export function ServiceDetailPage() {
  const { slug } = useParams<{ slug?: string }>();
  const service = getServiceBySlug(slug);
  const isAuthenticated = useCustomerAuthStore((state) => state.isAuthenticated);
  const [relatedOffset, setRelatedOffset] = useState(0);

  const createOrderTo = isAuthenticated ? "/customer/pickup-create" : "/login";

  useEffect(() => {
    document.title = service.seoTitle;
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement("meta");
      metaDesc.setAttribute("name", "description");
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute("content", service.seoDescription);
  }, [service.seoDescription, service.seoTitle]);

  const visibleRelated = Array.from({ length: 3 }, (_, idx) => {
    return RELATED_SERVICES[(relatedOffset + idx) % RELATED_SERVICES.length];
  });

  return (
    <article className="pb-16">
      {service.heroImageSrc ? (
        <section className="relative flex min-h-[200px] w-full items-center overflow-hidden bg-muted sm:min-h-[260px] lg:min-h-[300px] xl:min-h-[320px]">
          <img
            src={service.heroImageSrc}
            alt={service.heroImageAlt ?? service.title}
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
                {service.title}
              </h1>
            </div>
          </div>
        </section>
      ) : (
        <section className="relative w-full border-b bg-muted/40">
          <div className="mx-auto w-full max-w-[1680px] px-4 py-12 sm:px-6 sm:py-16 lg:px-10 lg:py-20 xl:px-14">
            <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
              <div className="space-y-4">
                <span className="block h-1.5 w-14 rounded-full bg-primary" aria-hidden="true" />
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
                  {service.title}
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                  {service.introSubtitle}
                </p>
              </div>
              <ImagePlaceholder
                label={service.heroImageLabel}
                hint="Sau này có ảnh banner dịch vụ bạn thay vào khung này"
                className="min-h-[210px] rounded-xl sm:min-h-[250px]"
              />
            </div>
          </div>
        </section>
      )}

      <div className="mx-auto w-full max-w-[1680px] px-4 pt-5 sm:px-6 lg:px-10 xl:px-14">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">
            Trang chủ
          </Link>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <Link to="/services" className="hover:text-foreground">
            Dịch vụ
          </Link>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span className="font-medium text-primary">{service.title}</span>
        </nav>
      </div>

      <section className="mx-auto w-full max-w-[1680px] space-y-12 px-4 py-14 sm:px-6 lg:px-10 lg:py-16 xl:px-14">
        <div className="mx-auto flex max-w-4xl flex-col items-center space-y-3 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {service.title}
          </h2>
          <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
          <p className="pt-1 text-base leading-relaxed text-muted-foreground sm:text-lg">
            {service.introSubtitle}
          </p>
        </div>

        {service.introVariant === "three-icons" && service.coreValues ? (
          <div className="mx-auto grid max-w-5xl gap-8 pt-4 sm:grid-cols-3">
            {service.coreValues.map((item) => (
              <div
                key={item.id}
                className="flex flex-col items-center space-y-4 rounded-2xl border bg-card p-8 text-center shadow-xs"
              >
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10">
                  <CoreValueIcon id={item.id} />
                </div>
                <p className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        ) : service.introVariant === "two-cards" && service.highlightCards ? (
          <div className="mx-auto max-w-6xl space-y-10">
            <div className="grid gap-6 md:grid-cols-2">
              {service.highlightCards.map((card) => (
                <Card key={card.id} className="overflow-hidden">
                  {card.imageSrc ? (
                    <div className="aspect-[16/10] w-full overflow-hidden border-b bg-muted/30">
                      <img
                        src={card.imageSrc}
                        alt={card.imageAlt ?? card.title}
                        className="block h-full w-full object-cover object-center"
                        loading="lazy"
                        draggable={false}
                      />
                    </div>
                  ) : (
                    <ImagePlaceholder
                      label={card.imageSlotLabel}
                      className="aspect-[16/9] w-full rounded-none border-x-0 border-t-0"
                    />
                  )}
                  <CardContent className="space-y-1.5 p-6 sm:p-8">
                    <h3 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                      {card.title}
                    </h3>
                    <p className="text-base text-muted-foreground sm:text-lg">
                      {card.subtitle}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="flex justify-center">
              <Button asChild size="lg" className="h-12 rounded-full px-8 text-base">
                <Link to={createOrderTo}>
                  <span>Tạo đơn hàng</span>
                </Link>
              </Button>
            </div>
          </div>
        ) : service.introVariant === "three-cards" && service.highlightCards ? (
          <div className="mx-auto max-w-6xl space-y-10">
            <div className="grid gap-6 md:grid-cols-3">
              {service.highlightCards.map((card) => (
                <Card key={card.id} className="overflow-hidden">
                  {card.imageSrc ? (
                    <div className="aspect-[16/10] w-full overflow-hidden border-b bg-muted/30">
                      <img
                        src={card.imageSrc}
                        alt={card.imageAlt ?? card.title}
                        className="block h-full w-full object-cover object-center"
                        loading="lazy"
                        draggable={false}
                      />
                    </div>
                  ) : (
                    <ImagePlaceholder
                      label={card.imageSlotLabel}
                      className="aspect-[16/10] w-full rounded-none border-x-0 border-t-0"
                    />
                  )}
                  <CardContent className="space-y-1 p-6">
                    <h3 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                      {card.title}
                    </h3>
                    <p className="text-base text-muted-foreground">
                      {card.subtitle}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="flex justify-center">
              <Button asChild size="lg" className="h-12 rounded-full px-8 text-base">
                <Link to={createOrderTo}>
                  <span>Tạo đơn hàng</span>
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
            <div className="relative pb-10 sm:pb-14 sm:pr-10">
              {service.primaryImageSrc ? (
                <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl border bg-muted/30 shadow-sm">
                  <img
                    src={service.primaryImageSrc}
                    alt={service.primaryImageAlt ?? service.title}
                    className="block h-full w-full object-cover object-center"
                    loading="lazy"
                    draggable={false}
                  />
                </div>
              ) : (
                <ImagePlaceholder
                  label={service.primaryImageLabel ?? "Khung ảnh chính dịch vụ (4:3)"}
                  hint="Khung ảnh lớn bên trái"
                  className="aspect-[4/3] w-full rounded-2xl"
                />
              )}
              <div className="mt-4 sm:absolute sm:bottom-0 sm:right-0 sm:mt-0 sm:w-56 md:w-64">
                {service.secondaryImageSrc ? (
                  <div className="aspect-square w-full overflow-hidden rounded-xl border-4 border-background bg-muted/30 shadow-md">
                    <img
                      src={service.secondaryImageSrc}
                      alt={service.secondaryImageAlt ?? service.title}
                      className="block h-full w-full object-cover object-center"
                      loading="lazy"
                      draggable={false}
                    />
                  </div>
                ) : (
                  <ImagePlaceholder
                    label={service.secondaryImageLabel ?? "Khung ảnh phụ góc phải (1:1)"}
                    className="aspect-square w-full rounded-xl border-4 border-background shadow-md"
                  />
                )}
              </div>
            </div>

            <div className="space-y-7">
              <div className="space-y-6">
                {service.packages?.map((pkg) => (
                  <div key={pkg.id} className="flex items-start gap-4">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-xs">
                      <PackageIcon id={pkg.id} />
                    </span>
                    <div className="space-y-1 pt-0.5">
                      <h3 className="text-xl font-bold tracking-tight sm:text-2xl">
                        {pkg.title}
                      </h3>
                      <p className="text-base text-muted-foreground">
                        {pkg.subtitle}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <Button asChild size="lg" className="h-12 rounded-full px-8 text-base">
                  <Link to={createOrderTo}>
                    <span>Tạo đơn hàng</span>
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>

      {service.blocks.map((block, index) => {
        const isEven = index % 2 === 0;
        const isImageLeft = block.imagePosition === "left";

        return (
          <section
            key={block.id}
            className={`w-full border-y py-14 lg:py-20 ${
              isEven ? "bg-muted/35" : "border-transparent bg-background"
            }`}
          >
            <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:gap-14">
              <div className={isImageLeft ? "lg:order-2" : "lg:order-1"}>
                <div className="space-y-6">
                  <div className="space-y-3">
                    <h2 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
                      {block.title}
                    </h2>
                    <span className="block h-1 w-14 rounded-full bg-primary" aria-hidden="true" />
                  </div>

                  <ul className="space-y-3.5 text-base leading-relaxed text-muted-foreground sm:text-lg">
                    {block.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5">
                        <span className="font-semibold text-primary" aria-hidden="true">
                          →
                        </span>
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center gap-3.5 pt-2">
                    <Button asChild size="lg" className="h-12 rounded-full px-7 text-base">
                      <Link to={createOrderTo}>
                        <span>Tạo đơn hàng</span>
                      </Link>
                    </Button>
                    {block.showRateButton && (
                      <Button asChild variant="outline" size="lg" className="h-12 rounded-full px-7 text-base">
                        <Link to="/rate-calculator">
                          <span>Tra cứu bảng giá</span>
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className={isImageLeft ? "lg:order-1" : "lg:order-2"}>
                {block.imageSrc ? (
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border bg-muted/30 shadow-sm">
                    <img
                      src={block.imageSrc}
                      alt={block.imageAlt ?? block.title}
                      className="block h-full w-full object-cover object-center"
                      loading="lazy"
                      draggable={false}
                    />
                  </div>
                ) : (
                  <ImagePlaceholder
                    label={block.imageSlotLabel}
                    hint={block.imageHint}
                    className="aspect-[16/10] w-full rounded-2xl"
                  />
                )}
              </div>
            </div>
          </section>
        );
      })}

      {service.pillarSection && (
        <section className="mx-auto w-full max-w-6xl space-y-12 px-4 pt-16 sm:px-6 lg:pt-20">
          <div className="flex flex-col items-center space-y-3 text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {service.pillarSection.title}
            </h2>
            <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            {service.pillarSection.items.map((pillar) => (
              <Card key={pillar.id} className="flex flex-col justify-between">
                <CardContent className="space-y-6 p-7 sm:p-8">
                  <div className="flex justify-center pt-1">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
                      <PillarIcon id={pillar.id} />
                    </div>
                  </div>

                  <h3 className="text-center text-xl font-bold tracking-tight">
                    {pillar.title}
                  </h3>

                  <ul className="space-y-3 text-base leading-relaxed text-muted-foreground">
                    {pillar.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5">
                        <span className="font-semibold text-primary" aria-hidden="true">
                          →
                        </span>
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>

                <div className="flex flex-wrap items-center justify-center gap-3 px-6 pb-8 pt-2">
                  <Button asChild size="default" className="h-11 rounded-full px-6 text-[15px]">
                    <Link to={createOrderTo}>
                      <span>Tạo đơn hàng</span>
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="default" className="h-11 rounded-full px-6 text-[15px]">
                    <Link to="/rate-calculator">
                      <span>Tra cứu bảng giá</span>
                    </Link>
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto w-full max-w-6xl space-y-10 px-4 pt-16 sm:px-6 lg:pt-20">
        <div className="flex flex-col items-center space-y-3 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Có thể bạn quan tâm
          </h2>
          <span className="h-1 w-16 rounded-full bg-primary" aria-hidden="true" />
        </div>

        <div className="flex items-center gap-3 sm:gap-6">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Dịch vụ liên quan trước"
            onClick={() =>
              setRelatedOffset(
                (prev) => (prev - 1 + RELATED_SERVICES.length) % RELATED_SERVICES.length,
              )
            }
            className="h-11 w-11 shrink-0 rounded-full"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </Button>

          <div className="grid flex-1 gap-6 md:grid-cols-3">
            {visibleRelated.map((item) => (
              <Card key={item.slug} className="group overflow-hidden">
                <div className="relative">
                  <ImagePlaceholder
                    label={item.imageSlotLabel}
                    className="aspect-[4/4.3] w-full rounded-none border-x-0 border-t-0"
                  />
                  <Button
                    asChild
                    size="sm"
                    className="absolute -bottom-4 right-5 rounded-full px-5 shadow-md"
                  >
                    <Link to={`/services/${item.slug}`}>
                      <span>Xem thêm</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
                <CardContent className="px-6 pb-6 pt-8">
                  <h3 className="text-lg font-bold tracking-tight sm:text-xl">
                    <Link to={`/services/${item.slug}`} className="hover:text-primary">
                      {item.title}
                    </Link>
                  </h3>
                </CardContent>
              </Card>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Dịch vụ liên quan tiếp theo"
            onClick={() =>
              setRelatedOffset((prev) => (prev + 1) % RELATED_SERVICES.length)
            }
            className="h-11 w-11 shrink-0 rounded-full"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      </section>
    </article>
  );
}