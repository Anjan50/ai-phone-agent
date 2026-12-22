"use client";

import { animate } from "motion/react";
import { useEffect, useRef } from "react";
import type { LucideIcon } from "lucide-react";
import { usePrefersReducedMotion } from "@/hooks/use-browser";
import { cn } from "@/lib/utils";

/** A number that counts up from zero the first time it appears. */
export function CountUp({ value, format = (n) => String(Math.round(n)) }: { value: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const reduced = usePrefersReducedMotion();
  const fmt = useRef(format);
  useEffect(() => { fmt.current = format; });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced) {
      el.textContent = fmt.current(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.7,
      ease: [0.2, 0.7, 0.2, 1],
      onUpdate: (n) => { el.textContent = fmt.current(n); },
    });
    from.current = value;
    return () => controls.stop();
  }, [value, reduced]);

  return (
    <>
      <span ref={ref} aria-hidden className="tabular-nums">{format(0)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

export function StatCard({ label, value, format, hint, icon: Icon, tone = "default" }: {
  label: string; value: number; format?: (n: number) => string; hint?: string; icon: LucideIcon; tone?: "default" | "brand";
}) {
  return (
    <div className={cn("rounded-2xl border p-5 shadow-soft", tone === "brand" ? "border-transparent bg-primary text-primary-foreground" : "bg-card")}>
      <div className="flex items-center justify-between gap-3">
        <p className={cn("text-sm font-medium", tone === "brand" ? "text-primary-foreground/85" : "text-muted-foreground")}>{label}</p>
        <Icon className={cn("size-4", tone === "brand" ? "text-primary-foreground/70" : "text-muted-foreground")} aria-hidden />
      </div>
      <p className="mt-3 text-4xl font-semibold tracking-tight">
        <CountUp value={value} format={format} />
      </p>
      {hint && <p className={cn("mt-1 text-xs", tone === "brand" ? "text-primary-foreground/75" : "text-muted-foreground")}>{hint}</p>}
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-2xl border bg-card p-5" aria-hidden>
      <div className="h-4 w-24 animate-pulse rounded bg-muted" />
      <div className="mt-4 h-9 w-16 animate-pulse rounded bg-muted" />
      <div className="mt-2 h-3 w-32 animate-pulse rounded bg-muted" />
    </div>
  );
}
