import { CalendarCheck, Info, PhoneForwarded, PhoneIncoming, PhoneOff, ShoppingBag } from "lucide-react";
import { statusLabel } from "@/lib/floor";
import { languageName, outcomeLabel } from "@/lib/format";
import type { Language, Outcome, SpotStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const chip = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

const outcomeStyle: Record<Outcome, { className: string; Icon: typeof Info }> = {
  booked: { className: "bg-ok-soft text-ok-ink", Icon: CalendarCheck },
  ordered: { className: "bg-ok-soft text-ok-ink", Icon: ShoppingBag },
  info: { className: "bg-muted text-foreground/80", Icon: Info },
  transferred: { className: "bg-pending-soft text-pending-ink", Icon: PhoneForwarded },
  saved: { className: "bg-brand-soft text-brand-ink", Icon: PhoneIncoming },
  dropped: { className: "bg-danger-soft text-danger-ink", Icon: PhoneOff },
};

/** How a call ended. Colour and icon both carry the meaning, so it reads without colour too. */
export function OutcomeChip({ outcome, className }: { outcome: Outcome; className?: string }) {
  const { className: tone, Icon } = outcomeStyle[outcome];
  return (
    <span className={cn(chip, tone, className)}>
      <Icon className="size-3" aria-hidden />
      {outcomeLabel[outcome]}
    </span>
  );
}

/** Marks something made while testing, so it isn't taken for a real caller's. */
export const TestChip = () => <span className={cn(chip, "bg-muted text-muted-foreground")}>Test</span>;

const statusStyle: Record<SpotStatus, string> = {
  free: "bg-muted text-muted-foreground",
  reserved: "bg-ok-soft text-ok-ink",
  pending: "bg-pending-soft text-pending-ink",
  live: "bg-live-soft text-live-ink",
};
const statusDot: Record<SpotStatus, string> = { free: "bg-free", reserved: "bg-ok", pending: "bg-pending", live: "bg-live animate-live" };

/** The state of a table or room. */
export function StatusChip({ status, className }: { status: SpotStatus; className?: string }) {
  return (
    <span className={cn(chip, statusStyle[status], className)}>
      <span aria-hidden className={cn("size-1.5 rounded-full", statusDot[status])} />
      {statusLabel[status]}
    </span>
  );
}

export function StatusDot({ status, className }: { status: SpotStatus; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 rounded-full", statusDot[status], className)} />;
}

/**
 * The language a caller spoke. A two-letter code, not a country flag: flag emoji do not
 * draw on Windows, and Spanish-speaking callers are not from one country.
 */
export function LanguageBadge({ language, className }: { language: Language; className?: string }) {
  return (
    <span
      className={cn("inline-flex h-5 min-w-7 items-center justify-center rounded-md border px-1 text-[11px] font-semibold tracking-wide",
        language === "es" ? "border-pending/40 bg-pending-soft text-pending-ink" : "border-border bg-card text-muted-foreground", className)}
    >
      <span aria-hidden>{language.toUpperCase()}</span>
      <span className="sr-only">{languageName[language]}</span>
    </span>
  );
}
