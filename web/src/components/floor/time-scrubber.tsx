"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Slider } from "radix-ui";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { scrubRange } from "@/lib/floor";
import { formatClock, formatDay } from "@/lib/format";
import type { Booking, FloorPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

export function scrubLabel(kind: FloorPlan["kind"], value: number): string {
  if (kind === "restaurant") return formatClock(value);
  return value === 0 ? `Tonight, ${formatDay(0, { weekday: false })}` : formatDay(value);
}

/**
 * Drag across the day (tables) or the next two weeks (rooms) and the map follows.
 * The bars behind the track show how full the place is at each step.
 */
export function TimeScrubber({ plan, bookings, value, onChange, now, title, className }: {
  plan: FloorPlan; bookings: Booking[]; value: number; onChange: (value: number) => void; now: number | null; title?: string; className?: string;
}) {
  const { min, max, step } = scrubRange(plan);
  const restaurant = plan.kind === "restaurant";
  const steps = useMemo(() => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step), [min, max, step]);
  const fill = useMemo(() => {
    const mine = bookings.filter((b) => b.planId === plan.id);
    return steps.map((t) => mine.filter((b) => b.start <= t && t < b.end).length / Math.max(1, plan.spots.length));
  }, [bookings, plan.id, plan.spots.length, steps]);
  const ticks = restaurant ? steps.filter((t) => t % 120 === 60) : steps.filter((t) => t % 2 === 0);
  const pct = (t: number) => ((t - min) / (max - min)) * 100;
  const clamp = (t: number) => Math.min(max, Math.max(min, t));
  const nowValue = now === null ? null : clamp(now);

  return (
    <div className={cn("rounded-2xl border bg-card p-4 shadow-soft", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted-foreground">
          Showing <span className="text-base font-semibold text-foreground tabular-nums">{title ?? scrubLabel(plan.kind, value)}</span>
        </p>
        <Button variant="outline" size="icon-sm" onClick={() => onChange(clamp(value - step))} disabled={value <= min}>
          <ChevronLeft aria-hidden />
          <span className="sr-only">{restaurant ? "15 minutes earlier" : "Previous night"}</span>
        </Button>
        <Button variant="outline" size="icon-sm" onClick={() => onChange(clamp(value + step))} disabled={value >= max}>
          <ChevronRight aria-hidden />
          <span className="sr-only">{restaurant ? "15 minutes later" : "Next night"}</span>
        </Button>
        {nowValue !== null && (
          <Button variant="outline" size="sm" onClick={() => onChange(nowValue)} disabled={value === nowValue}>
            {restaurant ? "Now" : "Tonight"}
          </Button>
        )}
      </div>

      <div className="relative mt-3 px-2.5">
        <div className="pointer-events-none flex h-9 items-end gap-px" aria-hidden>
          {fill.map((f, i) => (
            <span
              key={i}
              className={cn("flex-1 rounded-t-[2px] transition-colors", steps[i] === value ? "bg-primary" : "bg-primary/25")}
              style={{ height: `${Math.max(6, f * 100)}%` }}
            />
          ))}
        </div>
        <Slider.Root
          min={min} max={max} step={step} value={[value]} onValueChange={([v]) => onChange(v)}
          className="relative -mt-px flex h-6 w-full touch-none items-center select-none"
        >
          <Slider.Track className="relative h-1 w-full grow rounded-full bg-muted">
            <Slider.Range className="absolute h-full rounded-full bg-primary/40" />
          </Slider.Track>
          <Slider.Thumb
            aria-label={restaurant ? "Time of day" : "Night"}
            aria-valuetext={scrubLabel(plan.kind, value)}
            className="block size-5 rounded-full border-2 border-primary bg-card shadow-soft outline-none transition-transform hover:scale-110 focus-visible:ring-4 focus-visible:ring-ring/40"
          />
        </Slider.Root>
        <div className="relative mt-1 h-4 text-[11px] text-muted-foreground" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums" style={{ left: `${pct(t)}%` }}>
              {restaurant ? formatClock(t).replace(":00", "") : formatDay(t, { weekday: false })}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Taller bars mean more {restaurant ? "tables" : "rooms"} taken. Drag, or use the arrow keys.
      </p>
    </div>
  );
}
