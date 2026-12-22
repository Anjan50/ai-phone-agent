"use client";

import { CalendarCheck, PhoneIncoming } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { LiveDot } from "@/components/app/live-indicator";
import { FloorMap2D } from "@/components/floor/floor-map-2d";
import { usePrefersReducedMotion } from "@/hooks/use-browser";
import { viewPlan } from "@/lib/floor";
import { bookings } from "@/lib/mock/bookings";
import { floorPlans } from "@/lib/mock/floor-plans";
import { cn } from "@/lib/utils";

const plan = floorPlans[0];
const AT = 20 * 60;
const lines: { who: "caller" | "ai"; text: string }[] = [
  { who: "caller", text: "Hi, do you have a table for four tonight at eight?" },
  { who: "ai", text: "Let me check tonight at 8:00 PM for four." },
  { who: "ai", text: "Yes. You're booked: Table 12, 8:00 PM, party of four." },
];
// What is on screen at each step, and how long the step lasts.
const steps = [
  { lines: 0, table: "free", ms: 1400 },
  { lines: 1, table: "free", ms: 1900 },
  { lines: 2, table: "live", ms: 2200 },
  { lines: 3, table: "reserved", ms: 4200 },
] as const;

/**
 * The hero's looping picture of the product: a call comes in, the assistant answers,
 * and the table turns green on the floor map. Shown as a finished still when motion is reduced.
 */
export function HeroDemo({ className }: { className?: string }) {
  const reduced = usePrefersReducedMotion();
  const [tick, setTick] = useState(0);
  const step = reduced ? steps.length - 1 : tick % steps.length;
  const now = steps[step];

  useEffect(() => {
    if (reduced) return;
    const timer = setTimeout(() => setTick((t) => t + 1), steps[tick % steps.length].ms);
    return () => clearTimeout(timer);
  }, [tick, reduced]);

  const holds = now.table === "live" ? [{ callId: "demo", planId: plan.id, spotId: "T12", start: AT, end: AT + 90 }] : [];
  const booked = now.table === "reserved"
    ? [...bookings, { id: "demo", businessId: plan.businessId, planId: plan.id, spotId: "T12", guest: "Maya Thompson", phone: "", size: 4, start: AT, end: AT + 90, status: "confirmed" as const, source: "call" as const }]
    : bookings;
  const views = viewPlan(plan, booked, holds, AT);

  return (
    <div className={cn("relative", className)} role="img" aria-label="A caller asks for a table for four at eight. The assistant books Table 12 and the table turns green on the floor map.">
      <div className="rounded-3xl border bg-card p-4 shadow-lift sm:p-5" aria-hidden>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Tonight at 8:00 PM</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ok" /> Reserved <span className="ml-2 size-2 rounded-full bg-free" /> Free</span>
        </div>
        <FloorMap2D plan={plan} views={views} interactive={false} poppedId={now.table === "reserved" ? "T12" : null} className="mt-2" />
      </div>

      <div className="absolute -bottom-10 -left-3 w-[min(19rem,78%)] rounded-2xl border bg-card p-3.5 shadow-lift sm:-left-10" aria-hidden>
        <div className="flex items-center gap-2 text-xs">
          <LiveDot />
          <span className="font-medium text-live-ink">Live call</span>
          <PhoneIncoming className="ml-auto size-3.5 text-muted-foreground" />
          <span className="text-muted-foreground tabular-nums">+1 (520) 555-0120</span>
        </div>
        <div className="mt-2.5 flex min-h-[7.5rem] flex-col justify-end gap-1.5">
          <AnimatePresence initial={false}>
            {lines.slice(0, now.lines).map((l) => (
              <motion.p
                key={l.text} layout
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
                className={cn("max-w-[88%] rounded-xl px-2.5 py-1.5 text-xs leading-snug", l.who === "ai" ? "self-end rounded-br-sm bg-brand-soft" : "self-start rounded-bl-sm bg-muted")}
              >
                {l.text}
              </motion.p>
            ))}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {now.table === "reserved" && (
          <motion.div
            initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.25 }}
            className="absolute -top-4 -right-2 flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-xs font-medium shadow-lift sm:-right-6" aria-hidden
          >
            <CalendarCheck className="size-4 text-ok" /> Table 12 booked for 8:00 PM, party of 4
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
