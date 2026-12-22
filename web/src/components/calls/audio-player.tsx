"use client";

import { Pause, Play } from "lucide-react";
import { Slider } from "radix-ui";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDuration, formatDurationWords } from "@/lib/format";
import { cn } from "@/lib/utils";

/** A repeatable waveform shape from a call id, so the same call always looks the same. */
function waveform(seed: string, bars: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return Array.from({ length: bars }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177) + i;
    const noise = ((h >>> 0) % 1000) / 1000;
    const phrase = 0.55 + 0.45 * Math.sin(i / 5.5 + (seed.length % 7));
    return Math.max(0.12, Math.min(1, noise * 0.75 * phrase + 0.18));
  });
}

/**
 * Recording player with a waveform you can scrub.
 * Stub: there is no audio file in the sample data, so "playing" only moves the playhead.
 * To go live, pass the recording URL and drive `position` from an <audio> element's timeupdate.
 */
export function AudioPlayer({ id, durationSec, className }: { id: string; durationSec: number; className?: string }) {
  const bars = useMemo(() => waveform(id, 64), [id]);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const total = Math.max(1, durationSec);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setPosition((p) => {
        if (p + 0.25 >= total) {
          setPlaying(false);
          return total;
        }
        return p + 0.25;
      });
    }, 250);
    return () => clearInterval(timer);
  }, [playing, total]);

  const toggle = () => {
    if (!playing && position >= total) setPosition(0);
    setPlaying((p) => !p);
  };

  return (
    <div className={cn("rounded-xl border bg-card p-3", className)}>
      <div className="flex items-center gap-3">
        <Button size="icon-lg" className="rounded-full" onClick={toggle}>
          {playing ? <Pause aria-hidden /> : <Play className="translate-x-px" aria-hidden />}
          <span className="sr-only">{playing ? "Pause the recording" : "Play the recording"}</span>
        </Button>
        <div className="relative min-w-0 flex-1">
          <div className="flex h-10 items-center gap-[2px]" aria-hidden>
            {bars.map((b, i) => (
              <span
                key={i}
                className={cn("flex-1 rounded-full transition-colors", (i + 0.5) / bars.length <= position / total ? "bg-primary" : "bg-primary/25")}
                style={{ height: `${b * 100}%` }}
              />
            ))}
          </div>
          <Slider.Root
            min={0} max={total} step={1} value={[Math.round(position)]}
            onValueChange={([v]) => setPosition(v)}
            className="absolute inset-0 flex touch-none items-center select-none"
          >
            <Slider.Track className="h-full w-full grow" />
            <Slider.Thumb
              aria-label="Position in the recording"
              aria-valuetext={`${formatDurationWords(position)} of ${formatDurationWords(total)}`}
              className="block h-10 w-1 rounded-full bg-primary outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
            />
          </Slider.Root>
        </div>
        <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {formatDuration(position)} / {formatDuration(total)}
        </p>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">Sample recording. There is no sound in this demo.</p>
    </div>
  );
}
