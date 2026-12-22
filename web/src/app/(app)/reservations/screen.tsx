"use client";

import { Box, CalendarDays, Radio, Square } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBusiness } from "@/components/app/business-context";
import { StatusChip } from "@/components/app/chips";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, ErrorState } from "@/components/app/states";
import { FloorView } from "@/components/floor/floor-view";
import { AddBooking, BookingList, DayPicker } from "@/components/floor/bookings";
import { ReservationDetail } from "@/components/floor/reservation-detail";
import { SpotList } from "@/components/floor/spot-list";
import { scrubLabel, TimeScrubber } from "@/components/floor/time-scrubber";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useHydrated, useMediaQuery, usePrefersReducedMotion, useStored } from "@/hooks/use-browser";
import { useBookings, useCalls, useFloorPlans, viewState } from "@/hooks/use-data";
import { useLastLiveBooking, useLiveHolds } from "@/hooks/use-live";
import { nowMinutes } from "@/lib/clock";
import { scrubRange, viewPlan } from "@/lib/floor";
import { formatDayRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function ReservationsPage() {
  const { business } = useBusiness();
  const plans = useFloorPlans(business);
  const bookings = useBookings(business);
  const calls = useCalls(business);
  const holds = useLiveHolds();
  const lastBooking = useLastLiveBooking();
  const restaurant = business.type === "restaurant";

  const now = restaurant ? Math.floor(nowMinutes() / 15) * 15 : 0;
  const [chosenPlan, setChosenPlan] = useState<string | null>(null);
  const [chosenAt, setChosenAt] = useState<number | null>(null);
  const [chosenDay, setChosenDay] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  // While a live call is booking, the map follows it. Touching the controls takes over again.
  const [ignoredCall, setIgnoredCall] = useState<string | null>(null);
  const liveFocus = holds[0]
    ? { callId: holds[0].callId, planId: holds[0].planId, start: holds[0].start, day: holds[0].day }
    : lastBooking ? { callId: lastBooking.booking.callId ?? "", planId: lastBooking.booking.planId, start: lastBooking.booking.start, day: lastBooking.booking.day } : null;
  const following = liveFocus && liveFocus.callId !== ignoredCall ? liveFocus : null;
  const takeOver = () => { if (liveFocus) setIgnoredCall(liveFocus.callId); };

  const [pref, setPref] = useStored<"3d" | "2d">("hostline.map", "3d");
  const hydrated = useHydrated();
  const wide = useMediaQuery("(min-width: 768px)");
  const reduced = usePrefersReducedMotion();
  const can3d = hydrated && wide && !reduced;
  const mode = can3d ? pref : "2d";

  const state = viewState({ isPending: plans.isPending || bookings.isPending, isError: plans.isError || bookings.isError }, !bookings.data?.length && !!business.demo);
  const plan = plans.data?.find((p) => p.id === (following?.planId ?? chosenPlan)) ?? plans.data?.[0];
  // A restaurant's map shows one day at a time. A motel's slider already runs over the nights.
  const day = restaurant ? following?.day ?? (following ? 0 : chosenDay) : 0;
  const booked = (bookings.data ?? []).filter((b) => (b.day ?? 0) === day);
  const loose = (bookings.data ?? []).filter((b) => b.spotLabel === "" && (restaurant ? b.day === day : b.end > 0));
  const range = scrubRange(plan ?? { kind: business.type });
  const at = Math.min(range.max, Math.max(range.min, following?.start ?? chosenAt ?? now));
  const views = plan && bookings.data ? viewPlan(plan, booked, holds.filter((h) => (h.day ?? 0) === day), at) : [];
  const selectedView = views.find((v) => v.spot.id === selected) ?? null;
  const popped = lastBooking?.fresh && lastBooking.booking.planId === plan?.id ? lastBooking.booking.spotId : null;

  return (
    <>
      <PageHeader
        title="Reservations"
        description={restaurant ? "Your tables at any moment of the day. Drag the time to see tonight at 8." : "Your rooms, tonight and for the next two weeks."}
        actions={<>
          {!business.demo && <AddBooking day={day} plan={plan} />}
          {can3d && plan && state === "ready" ? (
            <div className="inline-flex rounded-lg border bg-card p-0.5" role="group" aria-label="Map style">
              {([["3d", "3D", Box], ["2d", "Flat", Square]] as const).map(([value, label, Icon]) => (
                <button
                  key={value} type="button" onClick={() => setPref(value)} aria-pressed={pref === value}
                  className={cn("inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring", pref === value && "bg-brand-soft text-brand-ink")}
                >
                  <Icon className="size-3.5" aria-hidden /> {label}
                </button>
              ))}
            </div>
          ) : null}
        </>}
      />

      {state === "error" ? (
        <ErrorState what="Your reservations" onRetry={() => { void plans.refetch(); void bookings.refetch(); }} />
      ) : state === "loading" ? (
        <div role="status" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Skeleton className="h-[26rem] w-full rounded-2xl" />
          <Skeleton className="h-[26rem] w-full rounded-2xl" />
          <span className="sr-only">Loading your floor plan</span>
        </div>
      ) : state === "empty" ? (
        <EmptyState
          icon={CalendarDays} title="No reservations yet"
          body={`Your ${restaurant ? "tables" : "rooms"} are set up. As soon as the assistant takes a booking, it lights up on the map here.`}
          action={<Button asChild><Link href="/test-call">Test your assistant</Link></Button>}
        />
      ) : (
        <>
        {!business.demo && restaurant && <DayPicker value={day} onChange={(d) => { takeOver(); setChosenDay(d); setSelected(null); }} />}
        {!plan ? (
          <div className="space-y-4">
            <p className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card px-5 py-4 text-sm shadow-soft">
              <span className="flex-1 basis-72">Add your {restaurant ? "tables" : "rooms"} to see them on a map. The assistant then gives each booking its own {restaurant ? "table" : "room"}, and never gives one out twice.</span>
              <Button asChild size="sm"><Link href="/settings#spots">Add {restaurant ? "tables" : "rooms"}</Link></Button>
            </p>
            <BookingList title={restaurant ? formatDayRelative(day) : "Staying now and coming up"} bookings={loose} empty={restaurant ? "Nobody is booked on this day." : "No stays booked."} />
          </div>
        ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4">
            {following && (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-live/30 bg-live-soft px-4 py-2.5 text-sm text-live-ink" role="status">
                <Radio className="size-4" aria-hidden />
                <span className="flex-1">
                  {holds[0] ? "Following a live call" : "Booked on a live call"}: showing {day ? `${formatDayRelative(day)}, ` : ""}{scrubLabel(plan.kind, at)}.
                </span>
                <button type="button" onClick={takeOver} className="rounded font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  Back to {restaurant ? "now" : "tonight"}
                </button>
              </p>
            )}

            <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
              <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
                {plans.data && plans.data.length > 1 ? (
                  <div className="inline-flex gap-1" role="group" aria-label="Area">
                    {plans.data.map((p) => (
                      <button
                        key={p.id} type="button" aria-pressed={p.id === plan.id}
                        onClick={() => { takeOver(); setChosenPlan(p.id); setSelected(null); if (following) setChosenAt(following.start); }}
                        className={cn("h-7 rounded-md px-2.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", p.id === plan.id && "bg-brand-soft text-brand-ink hover:text-brand-ink")}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm font-semibold">{plan.name}</p>
                )}
                <div className="ml-auto flex flex-wrap gap-1.5" aria-label="Colour key">
                  <StatusChip status="reserved" />{business.demo && <StatusChip status="pending" />}<StatusChip status="live" className="[&>span]:animate-none" /><StatusChip status="free" />
                </div>
              </div>
              <div className={cn(mode === "3d" ? "h-[26rem] xl:h-[30rem]" : "min-h-64")}>
                <FloorView mode={mode} plan={plan} views={views} selectedId={selected} poppedId={popped} onSelect={setSelected} />
              </div>
              {(mode === "3d" || !business.demo) && <p className="border-t px-4 py-2 text-xs text-muted-foreground">{!business.demo && `Your ${restaurant ? "tables" : "rooms"} are drawn in rows, not where they really stand. `}{mode === "3d" && <>Drag to turn the floor, scroll to zoom, click a {restaurant ? "table" : "room"} for details.</>}</p>}
            </div>

            <TimeScrubber
              plan={plan} bookings={booked} value={at} now={day === 0 ? now : null}
              title={day ? `${formatDayRelative(day)}, ${scrubLabel(plan.kind, at)}` : undefined}
              onChange={(v) => { takeOver(); setChosenAt(v); if (following) setChosenDay(day); }}
            />
            {loose.length > 0 && <BookingList title={`Waiting for a ${restaurant ? "table" : "room"}`} note={`No single ${restaurant ? "table fits this party" : "room fits these guests"}, or none was free. Open one to choose.`} bookings={loose} />}
          </div>

          <aside aria-label={restaurant ? "Tables" : "Rooms"} className="min-w-0">
            <div className="rounded-2xl border bg-card p-4 shadow-soft lg:sticky lg:top-20">
              <h2 className="text-sm font-semibold">
                {restaurant ? "Tables at" : "Rooms,"} <span className="tabular-nums">{scrubLabel(plan.kind, at)}</span>
              </h2>
              <SpotList plan={plan} views={views} selectedId={selected} onSelect={setSelected} className="mt-3" />
            </div>
          </aside>
        </div>
        )}
        </>
      )}

      {plan && (
        <ReservationDetail
          view={selectedView} plan={plan} bookings={booked} calls={calls.data ?? []}
          whenLabel={`${day ? `${formatDayRelative(day)}, ` : ""}${scrubLabel(plan.kind, at)}`} onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
