import { ArrowRight, ChevronLeft, ChevronRight, ImageIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { RelatedServiceCard } from "@/features/services/data/servicesData";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getVisibleCardsCount(): number {
  if (typeof window === "undefined") {
    return 3;
  }
  if (window.matchMedia("(min-width: 1024px)").matches) {
    return 3;
  }
  if (window.matchMedia("(min-width: 640px)").matches) {
    return 2;
  }
  return 1;
}

// ---------------------------------------------------------------------------
// ServiceCardSlider
// Input: danh sach the dich vu + khoa reset tuy chon khi doi trang chi tiet
// Output: slider responsive (PC 3 the lon + mui ten, Tablet 2, Mobile 1 + cham)
// ---------------------------------------------------------------------------

export function ServiceCardSlider({
  items,
  resetKey,
}: {
  items: RelatedServiceCard[];
  resetKey?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState<number>(getVisibleCardsCount);
  const [activeIndex, setActiveIndex] = useState(0);

  const maxStartIndex = Math.max(0, items.length - visibleCount);
  const canSlide = maxStartIndex > 0;

  useEffect(() => {
    const mqDesktop = window.matchMedia("(min-width: 1024px)");
    const mqTablet = window.matchMedia("(min-width: 640px)");
    const handleChange = () => setVisibleCount(getVisibleCardsCount());

    mqDesktop.addEventListener("change", handleChange);
    mqTablet.addEventListener("change", handleChange);
    return () => {
      mqDesktop.removeEventListener("change", handleChange);
      mqTablet.removeEventListener("change", handleChange);
    };
  }, []);

  const getStepWidth = useCallback((): number => {
    const track = trackRef.current;
    if (!track || track.children.length === 0) {
      return 0;
    }
    const first = track.children[0] as HTMLElement;
    if (track.children.length >= 2) {
      const second = track.children[1] as HTMLElement;
      return Math.max(1, second.offsetLeft - first.offsetLeft);
    }
    return Math.max(1, first.offsetWidth);
  }, []);

  const scrollToIndex = useCallback(
    (targetIndex: number, behavior: ScrollBehavior = "smooth") => {
      const track = trackRef.current;
      if (!track) {
        return;
      }
      const clamped = Math.max(0, Math.min(targetIndex, maxStartIndex));
      const step = getStepWidth();
      setActiveIndex(clamped);
      track.scrollTo({ left: clamped * step, behavior });
    },
    [getStepWidth, maxStartIndex],
  );

  useEffect(() => {
    if (activeIndex > maxStartIndex) {
      setActiveIndex(maxStartIndex);
    }
  }, [activeIndex, maxStartIndex]);

  useEffect(() => {
    scrollToIndex(0, "auto");
  }, [resetKey, scrollToIndex]);

  const handleTrackScroll = () => {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const step = getStepWidth();
    if (step <= 0) {
      return;
    }
    const nextIndex = Math.max(0, Math.min(Math.round(track.scrollLeft / step), maxStartIndex));
    if (nextIndex !== activeIndex) {
      setActiveIndex(nextIndex);
    }
  };

  const handlePrev = () => {
    scrollToIndex(activeIndex <= 0 ? maxStartIndex : activeIndex - 1);
  };

  const handleNext = () => {
    scrollToIndex(activeIndex >= maxStartIndex ? 0 : activeIndex + 1);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 lg:gap-6">
        {canSlide && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Dịch vụ trước"
            onClick={handlePrev}
            className="hidden h-12 w-12 shrink-0 rounded-full sm:inline-flex"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </Button>
        )}

        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          className="flex min-w-0 flex-1 snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] [-ms-overflow-style:none] sm:gap-6 xl:gap-8 [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item) => (
            <div
              key={item.slug}
              className="w-full shrink-0 snap-start sm:w-[calc((100%-1.5rem)/2)] lg:w-[calc((100%-3rem)/3)] xl:w-[calc((100%-4rem)/3)]"
            >
              <Card className="group h-full overflow-hidden rounded-2xl transition-shadow hover:shadow-md">
                <div className="relative">
                  {item.imageSrc ? (
                    <div className="aspect-[4/4.5] w-full overflow-hidden border-b bg-muted/30">
                      <img
                        src={item.imageSrc}
                        alt={item.imageAlt ?? item.title}
                        className="block h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                        loading="lazy"
                        draggable={false}
                      />
                    </div>
                  ) : (
                    <div className="flex aspect-[4/4.5] w-full flex-col items-center justify-center gap-2 border-b-2 border-dashed border-border bg-muted/60 p-6 text-center text-muted-foreground">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border bg-background">
                        <ImageIcon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="text-sm font-medium text-foreground/80">{item.imageSlotLabel}</p>
                    </div>
                  )}

                  <Button
                    asChild
                    size="default"
                    className="absolute -bottom-5 right-5 h-10 rounded-full px-6 text-sm shadow-md sm:h-11 sm:text-[15px]"
                  >
                    <Link to={`/services/${item.slug}`}>
                      <span>Xem thêm</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>

                <CardContent className="px-6 pb-7 pt-9 sm:px-7">
                  <h3 className="text-lg font-bold tracking-tight sm:text-xl lg:text-[22px]">
                    <Link to={`/services/${item.slug}`} className="transition-colors hover:text-primary">
                      {item.title}
                    </Link>
                  </h3>
                </CardContent>
              </Card>
            </div>
          ))}
        </div>

        {canSlide && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Dịch vụ tiếp theo"
            onClick={handleNext}
            className="hidden h-12 w-12 shrink-0 rounded-full sm:inline-flex"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </Button>
        )}
      </div>

      {canSlide && (
        <div className="flex items-center justify-center gap-2.5 lg:hidden" role="tablist" aria-label="Trang danh sách dịch vụ">
          {Array.from({ length: maxStartIndex + 1 }, (_, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Chuyển đến thẻ ${idx + 1}`}
                onClick={() => scrollToIndex(idx)}
                className={`h-2.5 w-2.5 rounded-full transition-all ${
                  isActive
                    ? "scale-110 bg-primary"
                    : "bg-muted-foreground/30 hover:bg-muted-foreground/50"
                }`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}