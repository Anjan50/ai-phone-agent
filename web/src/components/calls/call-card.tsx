"use client";

import { CalendarCheck, Search } from "lucide-react";
import { LanguageBadge } from "@/components/app/chips";
import { LiveDot } from "@/components/app/live-indicator";
import { useLiveTranscript } from "@/hooks/use-live";
import { useElapsed } from "@/hooks/use-ticker";
import { formatDuration, spotWord } from "@/lib/format";
import type { LiveCall } from "@/lib/live/types";
import type { BusinessType } from "@/lib/types";
import { cn } from "@/lib/utils";

export function LiveDuration({ since }: { since: number }) {
  const seconds = useElapsed(since);
  return <span className="tabular-nums">{formatDuration(seconds)}</span>;
}

const spotName = (type: BusinessType, spotId: string) => `${spotId.startsWith("P") ? "Patio table" : spotWord(type)} ${spotId.replace(/^[A-Z]/, "")}`;

/** A call that is happening now. Opens the live transcript. */
export function CallCard({ call, type, onOpen, compact }: { call: LiveCall; type: BusinessType; onOpen: () => void; compact?: boolean }) {
  const lines = useLiveTranscript(call.id);
  const last = lines[lines.length - 1];
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "group flex w-full flex-col rounded-2xl border border-live/30 bg-card p-4 text-left shadow-soft outline-none transition-[box-shadow,border-color] hover:border-live/60 hover:shadow-lift focus-visible:ring-2 focus-visible:ring-ring",
        compact && "min-w-64 sm:w-72",
      )}
      aria-label={`Live call from ${call.caller}. Open the transcript`}
    >
      <span className="flex w-full items-center gap-2">
        <LiveDot />
        <span className="text-xs font-medium text-live-ink">Live</span>
        <span className="ml-auto text-sm font-medium"><LiveDuration since={call.startedAt} /></span>
        <LanguageBadge language={call.language} />
      </span>
      <span className="mt-3 block text-base font-semibold tabular-nums">{call.caller}</span>
      <span className="mt-1 line-clamp-2 min-h-10 text-sm text-muted-foreground">
        {last ? (
          <>
            <span className="font-medium text-foreground/80">{last.role === "ai" ? "Assistant: " : last.role === "caller" ? "Caller: " : "You: "}</span>
            {last.text}
          </>
        ) : (
          "Connecting…"
        )}
      </span>
      {(call.hold || call.booked) && (
        <span className={cn("mt-3 inline-flex items-center gap-1.5 self-start rounded-full px-2 py-0.5 text-xs font-medium", call.booked ? "bg-ok-soft text-ok-ink" : "bg-live-soft text-live-ink")}>
          {call.booked ? <CalendarCheck className="size-3" aria-hidden /> : <Search className="size-3" aria-hidden />}
          {call.booked ? `Booked ${spotName(type, call.booked.spotId)}` : `Checking ${spotName(type, call.hold!.spotId)}`}
        </span>
      )}
    </button>
  );
}
