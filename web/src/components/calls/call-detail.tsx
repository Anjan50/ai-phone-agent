"use client";

import { CalendarCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { LanguageBadge, OutcomeChip, TestChip } from "@/components/app/chips";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatBookingWhen, formatCallTime, formatDayRelative, formatDuration, formatDurationWords, partyLabel, spotTitle, spotWord } from "@/lib/format";
import type { Booking, BusinessType, Call } from "@/lib/types";
import { AudioPlayer } from "./audio-player";
import { DeleteCall } from "./delete-call";
import { TranscriptBubble } from "./transcript";

/** Everything about one finished call: recording, summary, transcript, and the booking it made. */
export function CallDetailSheet({ call, booking, type, onClose }: {
  call: Call | null; booking?: Booking; type: BusinessType; onClose: () => void;
}) {
  return (
    <Sheet open={call !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {call && (
          <>
            <SheetHeader className="border-b px-5 py-4">
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <OutcomeChip outcome={call.outcome} />
                <LanguageBadge language={call.language} />
                {call.test && <TestChip />}
              </div>
              <SheetTitle className="text-lg tabular-nums">{call.caller}</SheetTitle>
              <SheetDescription>
                {call.when ?? formatCallTime(call.startedAt)}, {formatDurationWords(call.durationSec)}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-6 px-5 py-5">
              <section aria-labelledby="summary-h">
                <h3 id="summary-h" className="flex items-center gap-1.5 text-sm font-semibold">
                  <Sparkles className="size-3.5 text-primary" aria-hidden /> Summary
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed">{call.summary}</p>
              </section>

              {booking && (
                <section aria-labelledby="booking-h" className="rounded-xl border border-ok/30 bg-ok-soft/60 p-4">
                  <h3 id="booking-h" className="flex items-center gap-1.5 text-sm font-semibold text-ok-ink">
                    <CalendarCheck className="size-4" aria-hidden /> Booking made on this call
                  </h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    <div><dt className="text-xs text-muted-foreground">Guest</dt><dd className="font-medium">{booking.guest}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">{spotWord(type)}</dt><dd className="font-medium">{spotTitle(type, booking) || "Not chosen yet"}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">When</dt><dd className="font-medium">{booking.day ? `${formatDayRelative(booking.day)}, ` : ""}{formatBookingWhen(booking, type)}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Size</dt><dd className="font-medium">{partyLabel(booking, type)}</dd></div>
                    {booking.request && <div className="col-span-2"><dt className="text-xs text-muted-foreground">Special request</dt><dd className="font-medium">{booking.request}</dd></div>}
                  </dl>
                  <Button asChild variant="outline" size="sm" className="mt-3 bg-card">
                    <Link href="/reservations">Open reservations</Link>
                  </Button>
                </section>
              )}

              <section aria-labelledby="recording-h">
                <h3 id="recording-h" className="mb-2 text-sm font-semibold">Recording</h3>
                {call.recordingUrl === undefined ? (
                  <AudioPlayer key={call.id} id={call.id} durationSec={call.durationSec} />
                ) : call.recordingUrl ? (
                  <audio key={call.id} controls preload="none" src={call.recordingUrl} className="w-full" />
                ) : (
                  <p className="text-sm text-muted-foreground">{call.wiped ? "Deleted." : "No recording was saved for this call."}</p>
                )}
              </section>

              <section aria-labelledby="transcript-h">
                <h3 id="transcript-h" className="mb-3 text-sm font-semibold">Transcript</h3>
                {call.wiped ? (
                  <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                    The recording and transcript were deleted because they passed the age limit in your settings.
                  </p>
                ) : call.transcript.length > 1 ? (
                  <div className="space-y-4">
                    {call.transcript.map((l) => <TranscriptBubble key={l.id} role={l.role} text={l.text} time={formatDuration(l.at)} />)}
                  </div>
                ) : (
                  <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                    The caller hung up before saying anything, so there is nothing to read.
                  </p>
                )}
              </section>
              {call.recordingUrl !== undefined && <DeleteCall key={call.id} id={call.id} onDeleted={onClose} />}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
