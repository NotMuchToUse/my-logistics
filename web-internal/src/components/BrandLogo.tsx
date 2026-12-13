interface BrandLogoProps {
  variant?: "horizontal" | "compact" | "mark";
  subtitle?: string;
  className?: string;
  imgClassName?: string;
}

/**
 * Hiển thị biểu tượng và tên thương hiệu VietCargo đồng bộ màu nhận diện.
 */
export function BrandLogo({
  variant = "horizontal",
  subtitle = "Logistics",
  className,
  imgClassName,
}: BrandLogoProps) {
  if (variant === "mark") {
    return (
      <img
        src="/icons/vietcargo-mark.png"
        alt="VietCargo"
        className={["h-8 w-auto shrink-0 object-contain", className, imgClassName].filter(Boolean).join(" ")}
        draggable={false}
      />
    );
  }

  const isCompact = variant === "compact";

  return (
    <span className={["inline-flex min-w-0 items-center gap-2.5", className].filter(Boolean).join(" ")}>
      <img
        src="/icons/vietcargo-mark.png"
        alt=""
        aria-hidden="true"
        className={[
          "w-auto shrink-0 object-contain",
          isCompact ? "h-7" : "h-9",
          imgClassName,
        ].filter(Boolean).join(" ")}
        draggable={false}
      />
      <span className="flex min-w-0 flex-col leading-none">
        <span
          className={[
            "truncate font-extrabold tracking-tight",
            isCompact ? "text-base" : "text-[17px]",
          ].join(" ")}
        >
          <span className="text-[#0B1F3A] dark:text-slate-100">Viet</span>
          <span className="text-[#FF6B00]">Cargo</span>
        </span>
        {!isCompact && subtitle ? (
          <span className="mt-1 truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );
}