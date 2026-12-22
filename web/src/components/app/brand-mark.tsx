import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** A phone receiver resting in a rounded square: the "host" who picks up. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <path
        d="M9.5 20.5c0-5 2.9-8.5 6.5-8.5s6.5 3.500 6.500 8.500"
        fill="none" strokeWidth="2.600" strokeLinecap="round" className="stroke-primary-foreground"
      />
      <rect x="7" y="19" width="5" height="5" rx="1.800" className="fill-primary-foreground" />
      <rect x="20" y="19" width="5" height="5" rx="1.800" className="fill-primary-foreground" />
      <circle cx="16" cy="9" r="1.700" className="fill-primary-foreground" />
    </svg>
  );
}

export function BrandLockup({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-semibold tracking-tight", className)}>
      <BrandMark />
      {!compact && <span className="text-[17px]">{brand.name}</span>}
    </span>
  );
}
