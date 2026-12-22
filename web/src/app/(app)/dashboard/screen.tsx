"use client";

import { CalendarCheck, CalendarDays, Clock, Phone, PhoneIncoming, Radio } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBusiness } from "@/components/app/business-context";
import { CallsByHour } from "@/components/app/calls-chart";
import { LanguageBadge, OutcomeChip, StatusChip, TestChip } from "@/components/app/chips";
import { LiveDot } from "@/components/app/live-indicator";
import { demoSteps, firstSteps, OnboardingChecklist } from "@/components/app/onboarding";
import { PageHeader, Panel } from "@/components/app/page-header";
import { StatCard, StatCardSkeleton } from "@/components/app/stat-card";
import { EmptyState, ErrorState } from "@/components/app/states";
import { CallCard } from "@/components/calls/call-card";
import { CallDetailSheet } from "@/components/calls/call-detail";
import { LiveTranscriptSheet } from "@/components/calls/live-transcript";
import { FloorMap2D } from "@/components/floor/floor-map-2d";
import { scrubLabel } from "@/components/floor/time-scrubber";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBookings, useCalls, useFloorPlans, useFollowUps, viewState } from "@/hooks/use-data";
import { useLastLiveBooking, useLiveCalls, useLiveHolds } from "@/hooks/use-live";
import { nowMinutes } from "@/lib/clock";
import { viewPlan } from "@/lib/floor";
import { dayOffsetOf, formatBookingWhen, formatCallTime, formatDay, formatDuration, partyLabel, spotTitle } from "@/lib/format";

export default function DashboardPage() {
  const { business, person } = useBusiness();
  const calls = useCalls(business);
  const bookings = useBookings(business);
  const plans = useFloorPlans(business);
  const followUps = (useFollowUps(business).data ?? []).filter((f) => !f.done); // already most urgent first
  const live = useLiveCalls();
  const holds = useLiveHolds();
  const lastBooking = useLastLiveBooking();
  const [liveId, setLiveId] = useState<string | null>(null);
  const [callId, setCallId] = useState<string | null>(null);
  const restaurant = business.type === "restaurant";
  const part = nowMinutes() < 12 * 60 ? "morning" : nowMinutes() < 17 * 60 ? "afternoon" : "evening";
  const waiting = !business.demo && calls.data?.every((c) => c.test); // no real caller yet

  const today = (calls.data ?? []).filter((c) => dayOffsetOf(c.startedAt) === 0 && !c.test);
  const real = live.filter((c) => !c.test);
  const answered = today.filter((c) => c.outcome !== "dropped");
  const avg = answered.length ? answered.reduce((n, c) => n + c.durationSec, 0) / answered.length : 0;
  const state = viewState({ isPending: calls.isPending || bookings.isPending || plans.isPending, isError: calls.isError || bookings.isError || plans.isError }, false);
  const retry = () => { void calls.refetch(); void bookings.refetch(); void plans.refetch(); };

  // The map preview follows the live call's table; otherwise it shows the next booking.
  const focus = holds.find((h) => !h.day) ?? (lastBooking && !lastBooking.booking.day ? { planId: lastBooking.booking.planId, start: lastBooking.booking.start } : null);
  const plan = plans.data?.find((p) => p.id === focus?.planId) ?? plans.data?.[0];
  const tonight = (bookings.data ?? []).filter((b) => !b.day); // rooms have no day of their own: their start says it
  const upcoming = tonight
    .filter((b) => (restaurant ? b.end > nowMinutes() : b.start <= 0 && b.end > 0))
    .sort((a, b) => a.start - b.start || a.spotId.localeCompare(b.spotId));
  const evening = Math.max(20 * 60, Math.ceil(nowMinutes() / 30) * 30);
  const at = focus?.start ?? (restaurant ? (business.demo ? evening : upcoming[0]?.start ?? evening) : 0);
  const views = plan && bookings.data ? viewPlan(plan, tonight, holds.filter((h) => !h.day), at) : [];
  const selectedCall = calls.data?.find((c) => c.id === callId) ?? null;

  return (
    <>
      <PageHeader
        title={`Good ${part}${person.name ? `, ${person.name.split(" ")[0]}` : ""}`}
        description={`${formatDay(0)} at ${business.name}. ${business.isNew ? "Let's get your phone connected." : "Here's what your phone has been doing."}`}
      />

      {state === "error" ? (
        <ErrorState what="Your dashboard" onRetry={retry} />
      ) : (
        <div className="space-y-6">
          {business.isNew && <OnboardingChecklist steps={demoSteps} />}
          {waiting && <OnboardingChecklist steps={firstSteps(business.type, !!plans.data?.length, !!calls.data?.length)} />}

          <section aria-label="Today in numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {state === "loading" ? (
              Array.from({ length: 4 }, (_, i) => <StatCardSkeleton key={i} />)
            ) : (
              <>
                <StatCard label="Calls today" value={today.length + real.length} icon={Phone} hint={real.length ? `${real.length} happening now` : "Answered by the assistant"} />
                <StatCard label="Bookings today" value={today.filter((c) => c.outcome === "booked").length} icon={CalendarCheck} hint="Taken over the phone" tone="brand" />
                <StatCard label="Missed calls saved" value={today.filter((c) => c.rescued).length} icon={PhoneIncoming} hint="Staff couldn't pick up, the assistant did" />
                <StatCard label="Average call" value={avg} format={(n) => formatDuration(n)} icon={Clock} hint="Minutes and seconds" />
              </>
            )}
          </section>

          <section aria-labelledby="live-h" className="rounded-2xl border bg-card p-5 shadow-soft">
            <div className="flex items-center justify-between gap-3">
              <h2 id="live-h" className="flex items-center gap-2 text-sm font-semibold">
                {live.length > 0 ? <LiveDot /> : <Radio className="size-4 text-muted-foreground" aria-hidden />}
                Live now
              </h2>
              <Button asChild variant="ghost" size="sm"><Link href="/live">Open live view</Link></Button>
            </div>
            {live.length > 0 ? (
              <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
                {live.map((c) => <CallCard key={c.id} call={c} type={business.type} onOpen={() => setLiveId(c.id)} compact />)}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                {business.isNew ? "Calls will appear here once your phone is forwarded." : "No calls right now. The assistant is ready for the next one."}
              </p>
            )}
          </section>

          {followUps.length > 0 && (
            <section aria-labelledby="needs-h" className="rounded-2xl border bg-card p-5 shadow-soft">
              <div className="flex items-center justify-between gap-3">
                <h2 id="needs-h" className="flex items-center gap-2 text-sm font-semibold">Needs you</h2>
                <Button asChild variant="ghost" size="sm"><Link href="/follow-ups">See all follow-ups</Link></Button>
              </div>
              <ul className="mt-2 divide-y">
                {followUps.slice(0, 3).map((f) => (
                  <li key={f.id} className="flex flex-wrap items-baseline gap-x-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 basis-60 font-medium">{f.title}{f.kind === "urgent" && <span className="ml-2 rounded-full bg-danger-soft px-2 py-0.5 text-xs text-danger-ink">Urgent</span>}</span>
                    <span className="text-xs text-muted-foreground">{f.when}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid gap-6 xl:grid-cols-5">
            <Panel
              className="xl:col-span-3"
              title={restaurant ? "Today's reservations" : "Tonight's rooms"}
              action={<Button asChild variant="ghost" size="sm"><Link href="/reservations">Open reservations</Link></Button>}
            >
              {state === "loading" ? (
                <Skeleton className="h-64 w-full rounded-xl" />
              ) : upcoming.length === 0 ? (
                <EmptyState
                  icon={CalendarDays} title="No reservations yet"
                  body={`Nobody is booked for ${restaurant ? "the rest of today" : "tonight"}. A booking the assistant takes lands here straight away.`}
                  action={<Button asChild variant="outline"><Link href="/reservations">See other days</Link></Button>}
                />
              ) : (
                <div className={plan ? "grid gap-5 md:grid-cols-2" : undefined}>
                  {plan && <div>
                    <p className="mb-2 text-xs text-muted-foreground">
                      {plan.name}{restaurant ? " at" : ","} <span className="font-medium text-foreground">{scrubLabel(plan.kind, at)}</span>
                    </p>
                    <Link href="/reservations" className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Open the reservations map">
                      <FloorMap2D plan={plan} views={views} interactive={false} poppedId={lastBooking?.fresh ? lastBooking.booking.spotId : null} />
                    </Link>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <StatusChip status="reserved" />{business.demo && <StatusChip status="pending" />}<StatusChip status="free" />
                    </div>
                  </div>}
                  <ul className="divide-y self-start rounded-xl border text-sm">
                    {upcoming.slice(0, 6).map((b) => (
                      <li key={b.id} className="flex items-center gap-3 px-3 py-2.5">
                        <span className="w-16 shrink-0 font-medium tabular-nums">{restaurant ? formatBookingWhen(b, business.type) : spotTitle(business.type, b) || "No room"}</span>
                        <span className="min-w-0 flex-1 truncate">{b.guest}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {restaurant ? partyLabel(b, business.type) : `${b.end - b.start}n`}
                        </span>
                      </li>
                    ))}
                    {upcoming.length > 6 && <li className="px-3 py-2 text-xs text-muted-foreground">and {upcoming.length - 6} more</li>}
                  </ul>
                </div>
              )}
            </Panel>

            <Panel className="xl:col-span-2" title="Recent calls" action={<Button asChild variant="ghost" size="sm"><Link href="/calls">See all calls</Link></Button>}>
              {state === "loading" ? (
                <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
              ) : !calls.data?.length ? (
                <EmptyState icon={Phone} title="No calls yet" body="Your first answered call will show up here with its recording and summary." />
              ) : (
                <>
                  <ul className="-mx-2">
                    {calls.data.slice(0, 5).map((c) => (
                      <li key={c.id}>
                        <button
                          type="button" onClick={() => setCallId(c.id)}
                          className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium tabular-nums">{c.caller}</span>
                            <span className="block truncate text-xs text-muted-foreground">{formatCallTime(c.startedAt)}</span>
                          </span>
                          {c.test && <TestChip />}
                          <LanguageBadge language={c.language} />
                          <OutcomeChip outcome={c.outcome} />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <h3 className="mt-5 mb-2 text-xs font-medium text-muted-foreground">Calls per hour today</h3>
                  <CallsByHour calls={today} />
                </>
              )}
            </Panel>
          </div>
        </div>
      )}

      <LiveTranscriptSheet callId={liveId} onClose={() => setLiveId(null)} />
      <CallDetailSheet call={selectedCall} booking={bookings.data?.find((b) => b.callId === callId)} type={business.type} onClose={() => setCallId(null)} />
    </>
  );
}
