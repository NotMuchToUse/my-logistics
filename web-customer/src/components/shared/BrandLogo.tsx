import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "navbar" | "full";
  className?: string;
}

export function BrandLogo({
  variant = "navbar",
  className,
}: BrandLogoProps) {
  if (variant === "full") {
    return (
      <img
        src="/vietcargo-logo.png"
        alt="VietCargo — Nhanh, An Toàn, Tiện Lợi"
        className={cn("h-20 w-auto object-contain", className)}
      />
    );
  }

  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap", className)}>
      <img
        src="/vietcargo-mark.png"
        alt=""
        aria-hidden="true"
        className="h-9 w-auto shrink-0 object-contain"
      />
      <span className="text-2xl font-extrabold leading-none tracking-tight">
        <span className="text-foreground">Viet</span>
        <span className="text-primary">Cargo</span>
      </span>
    </span>
  );
}