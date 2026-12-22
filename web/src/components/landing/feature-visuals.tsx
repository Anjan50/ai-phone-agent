"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { LiveDot } from "@/components/app/live-indicator";
import { usePrefersReducedMotion } from "@/hooks/use-browser";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Counts 0, 1, 2… on a timer, and holds still when motion is reduced. */
function useLoop(length: number, ms: number): number {
  const reduced = usePrefersReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => setI((n) => (n + 1) % length), ms);
    return () => clearInterval(timer);
  }, [length, ms, reduced]);
  return reduced ? length - 1 : i;
}

export function LiveCallsVisual() {
  const t = useLoop(40, 1000);
  return (
    <div className="grid gap-2.5 sm:grid-cols-2" aria-hidden>
      {[{ n: "+1 (520) 555-0142", s: 34, lang: "EN", line: "Booking a table for four" }, { n: "+1 (520) 555-0163", s: 8, lang: "ES", line: "Preguntando por el horario" }].map((c) => (
        <div key={c.n} className="rounded-xl border border-live/30 bg-card p-3">
          <div className="flex items-center gap-2 text-xs">
            <LiveDot /><span className="font-medium text-live-ink">Live</span>
            <span className="ml-auto font-medium tabular-nums">{formatDuration(c.s + t)}</span>
            <span className="rounded border px-1 text-[10px] font-semibold text-muted-foreground">{c.lang}</span>
          </div>
          <p className="mt-2 text-sm font-semibold tabular-nums">{c.n}</p>
          <p className="text-xs text-muted-foreground">{c.line}</p>
        </div>
      ))}
    </div>
  );
}

const typed = "We open at 11 and the kitchen takes orders until 9:30 tonight.";
export function TranscriptVisual() {
  const words = typed.split(" ");
  const i = useLoop(words.length + 6, 220);
  const shown = Math.min(words.length, i + 1);
  return (
    <div className="space-y-2" aria-hidden>
      <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-md bg-muted px-3 py-2 text-sm">What time do you close tonight?</p>
      <p className={cn("ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand-soft px-3 py-2 text-sm", shown < words.length && "caret")}>
        {words.slice(0, shown).join(" ")}
      </p>
    </div>
  );
}

const cells = [1, 0, 2, 1, 0, 1, 1, 0, 0, 1, 2, 0];
export function FloorVisual() {
  const i = useLoop(4, 1600);
  return (
    <div className="grid grid-cols-6 gap-2" aria-hidden>
      {cells.map((c, n) => {
        const booked = c === 1 || (n === 7 && i >= 2) || (n === 2 && i >= 3);
        const live = n === 7 && i === 1;
        return (
          <motion.span
            key={n} animate={{ scale: (n === 7 && i === 2) ? [1, 1.18, 1] : 1 }} transition={{ duration: 0.4 }}
            className={cn("aspect-square rounded-lg transition-colors duration-300", live ? "bg-live" : booked ? "bg-ok" : c === 2 && !(n === 2 && i >= 3) ? "bg-pending" : "bg-free", n % 3 === 0 && "rounded-full")}
          />
        );
      })}
    </div>
  );
}

export function LanguagesVisual() {
  const i = useLoop(2, 2600);
  const es = i === 1;
  return (
    <div className="space-y-2" aria-hidden>
      <p className="w-fit rounded-2xl rounded-bl-md bg-muted px-3 py-2 text-sm">{es ? "¿Tienen mesa para dos?" : "Do you have a table for two?"}</p>
      <p className="ml-auto w-fit rounded-2xl rounded-br-md bg-brand-soft px-3 py-2 text-sm">{es ? "Sí, ¿a qué hora?" : "Yes. What time?"}</p>
      <p className="text-right text-xs text-muted-foreground">Answered in {es ? "Spanish" : "English"}</p>
    </div>
  );
}

const bars = [30, 55, 80, 45, 70, 95, 60, 35, 75, 50, 85, 40, 65, 90, 55, 30, 70, 45, 80, 60, 35, 75, 50, 65];
export function RecordingVisual() {
  const i = useLoop(bars.length + 4, 260);
  return (
    <div aria-hidden>
      <div className="flex h-10 items-center gap-[3px]">
        {bars.map((b, n) => <span key={n} className={cn("flex-1 rounded-full transition-colors", n <= i ? "bg-primary" : "bg-primary/25")} style={{ height: `${b}%` }} />)}
      </div>
      <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs"><span className="font-semibold">Summary:</span> Booked Table 8 for 7:00 PM, party of 4.</p>
    </div>
  );
}
