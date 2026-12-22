"use client";

import { Phone, UserRound } from "lucide-react";
import Link from "next/link";
import { OutcomeChip, StatusChip } from "@/components/app/chips";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BookingActions } from "./bookings";
import type { SpotView } from "@/lib/floor";
import { formatBookingWhen, formatCallTime, formatClock, formatDay, partyLabel, spotWord } from "@/lib/format";
import type { Booking, Call, FloorPlan } from "@/lib/types";

/** What you see after choosing a table or room: who has it, when, and the call it came from. */
export function ReservationDetail({ view, plan, bookings, calls, whenLabel, onClose }: {
  view: SpotView | null; plan: FloorPlan; bookings: Booking[]; calls: Call[]; whenLabel: string; onClose: () => void;
}) {
  const kind = plan.kind;
  const booking = view?.booking;
  const call = booking?.callId ? calls.find((c) => c.id === booking.callId) : undefined;
  const all = view ? bookings.filter((b) => b.planId === plan.id && b.spotId === view.spot.id).sort((a, b) => a.start - b.start) : [];

  return (
    <Sheet open={view !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        {view && (
          <>
            <SheetHeader className="border-b px-5 py-4">
              <div className="pr-8"><StatusChip status={view.status} /></div>
              <SheetTitle className="text-lg">
                {spotWord(kind)} {view.spot.label}
              </SheetTitle>
              <SheetDescription>
                {plan.name}, {kind === "motel" ? view.spot.kind?.toLowerCase() : `seats ${view.spot.seats}`}. Showing {whenLabel}.
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-6 px-5 py-5">
              {booking ? (
                <section aria-label="Reservation">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
                    <div className="col-span-2">
                      <dt className="text-xs text-muted-foreground">Guest</dt>
                      <dd className="mt-0.5 text-base font-semibold">{booking.guest}</dd>
                      <dd className="text-muted-foreground tabular-nums">{booking.phone}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">{kind === "motel" ? "Stay" : "Time"}</dt>
                      <dd className="mt-0.5 font-medium">
                        {kind === "motel" ? `${formatDay(booking.start)} to ${formatDay(booking.end)}` : `${formatClock(booking.start)} to ${formatClock(booking.end)}`}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">{kind === "motel" ? "Guests" : "Party"}</dt>
                      <dd className="mt-0.5 font-medium">{partyLabel(booking, kind)}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs text-muted-foreground">Special request</dt>
                      <dd className="mt-0.5 font-medium">{booking.request ?? <span className="font-normal text-muted-foreground">None</span>}</dd>
                    </div>
                  </dl>
                  {booking.status === "pending" && (
                    <p className="mt-4 rounded-lg bg-pending-soft px-3 py-2 text-sm text-pending-ink">
                      Pending: the guest hasn&apos;t confirmed by text yet. The {spotWord(kind).toLowerCase()} is held for them.
                    </p>
                  )}
                </section>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {view.status === "live"
                    ? "The assistant is on a call and is booking this right now."
                    : view.next
                      ? `Free at this time. Next: ${view.next.guest}, ${formatBookingWhen(view.next, kind)}.`
                      : `Free, with nothing booked ${kind === "motel" ? "in the next two weeks" : "for the rest of the day"}.`}
                </p>
              )}

              {booking?.spotLabel !== undefined && <BookingActions key={booking.id} booking={booking} onDone={onClose} />}

              {booking && (
                <section aria-labelledby="source-h">
                  <h3 id="source-h" className="mb-2 text-sm font-semibold">Where it came from</h3>
                  {call ? (
                    <div className="rounded-xl border p-3.5 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <Phone className="size-4 text-muted-foreground" aria-hidden />
                        <span className="font-medium tabular-nums">{call.caller}</span>
                        <OutcomeChip outcome={call.outcome} />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{formatCallTime(call.startedAt)}, answered by the assistant</p>
                      <p className="mt-2 text-muted-foreground">{call.summary}</p>
                      <Button asChild variant="outline" size="sm" className="mt-3"><Link href="/calls">Open the call log</Link></Button>
                    </div>
                  ) : (
                    <p className="flex items-center gap-2 rounded-xl border p-3.5 text-sm text-muted-foreground">
                      {booking.source === "staff" ? <UserRound className="size-4" aria-hidden /> : <Phone className="size-4" aria-hidden />}
                      {booking.source === "staff" ? "Added by your staff." : "Taken over the phone by the assistant."}
                    </p>
                  )}
                </section>
              )}

              {all.length > 0 && (
                <section aria-labelledby="all-h">
                  <h3 id="all-h" className="mb-2 text-sm font-semibold">
                    {kind === "motel" ? "Upcoming stays in this room" : "Everyone at this table that day"}
                  </h3>
                  <ul className="divide-y rounded-xl border text-sm">
                    {all.map((b) => (
                      <li key={b.id} className="flex items-center gap-3 px-3 py-2.5" aria-current={b.id === booking?.id ? "true" : undefined}>
                        <span className={`size-2 shrink-0 rounded-full ${b.status === "pending" ? "bg-pending" : "bg-ok"}`} aria-hidden />
                        <span className="w-28 shrink-0 font-medium tabular-nums">{formatBookingWhen(b, kind)}</span>
                        <span className="min-w-0 flex-1 truncate">{b.guest}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{partyLabel(b, kind)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
