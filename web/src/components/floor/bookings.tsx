"use client";

import { CalendarX, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { TestChip } from "@/components/app/chips";
import { ConfirmButton } from "@/components/app/confirm-button";
import { Field } from "@/components/settings/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useBookingActions, useFloorPlans } from "@/hooks/use-data";
import { reason } from "@/lib/backend";
import { formatBookingWhen, formatDay, formatDayRelative, isoAt, partyLabel, spotTitle, spotWord } from "@/lib/format";
import type { Booking, FloorPlan } from "@/lib/types";

/** Which day the tables are shown for. */
export function DayPicker({ value, onChange }: { value: number; onChange: (day: number) => void }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Day">
      <Button variant="outline" size="icon" onClick={() => onChange(value - 1)} disabled={value <= -30}><ChevronLeft aria-hidden /><span className="sr-only">Previous day</span></Button>
      <p className="min-w-32 text-center font-semibold" aria-live="polite">{formatDayRelative(value)}</p>
      <Button variant="outline" size="icon" onClick={() => onChange(value + 1)}><ChevronRight aria-hidden /><span className="sr-only">Next day</span></Button>
      {value !== 0 && <Button variant="ghost" onClick={() => onChange(0)}>Back to today</Button>}
    </div>
  );
}

/** Bookings as plain rows. Opening one lets staff give it a table or room, or cancel it. */
export function BookingList({ title, note, bookings, empty }: { title: string; note?: string; bookings: Booking[]; empty?: string }) {
  const { business } = useBusiness();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = bookings.find((b) => b.id === openId);
  const when = (b: Booking) => formatBookingWhen(b, business.type);
  return (
    <section className="rounded-2xl border bg-card shadow-soft" aria-label={title}>
      <div className="px-5 pt-4 pb-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {note && <p className="mt-0.5 text-sm text-muted-foreground">{note}</p>}
      </div>
      {bookings.length === 0 ? <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">{empty}</p> : (
        <ul className="divide-y border-t text-sm">
          {[...bookings].sort((a, b) => a.start - b.start).map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => setOpenId(b.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
                <span className="w-40 font-medium tabular-nums">{when(b)}</span>
                <span className="min-w-0 flex-1 basis-32 truncate">{b.guest}</span>
                {b.test && <TestChip />}
                <span className="text-muted-foreground">{partyLabel(b, business.type)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          {open && (
            <>
              <SheetHeader className="border-b px-5 py-4">
                <SheetTitle className="text-lg">{open.guest}</SheetTitle>
                <SheetDescription>{open.day !== undefined && `${formatDayRelative(open.day)}, `}{when(open)}. {partyLabel(open, business.type)}.</SheetDescription>
              </SheetHeader>
              <div className="space-y-6 px-5 py-5">
                <dl className="space-y-4 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Phone</dt><dd className="mt-0.5 font-medium tabular-nums">{open.phone || "None given"}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Special request</dt><dd className="mt-0.5 font-medium">{open.request ?? "None"}</dd></div>
                </dl>
                <BookingActions key={open.id} booking={open} onDone={() => setOpenId(null)} />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}

const NONE = "-";

/** Move or cancel a real booking. */
export function BookingActions({ booking, onDone }: { booking: Booking; onDone: () => void }) {
  const { business } = useBusiness();
  const spots = useFloorPlans(business).data?.[0]?.spots ?? [];
  const { move, cancel } = useBookingActions(business);
  const word = spotWord(business.type).toLowerCase();
  return (
    <section className="space-y-4" aria-label="Change this booking">
      {spots.length > 0 && (
        <Field label={spotWord(business.type)} hint={`Only a ${word} that is free then can be chosen.`}>
          {(p) => (
            <Select
              value={booking.spotId || NONE} disabled={move.isPending}
              onValueChange={(v) => move.mutate({ id: booking.id, spot: v === NONE ? "" : v }, {
                onSuccess: () => { toast.success(v === NONE ? `${booking.guest} has no ${word} now` : `${booking.guest} moved to ${spotTitle(business.type, { spotId: v, spotLabel: v }).toLowerCase()}`); onDone(); },
                onError: (e) => toast.error("Booking not moved", { description: reason(e) }),
              })}
            >
              <SelectTrigger {...p} className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Not chosen yet</SelectItem>
                {spots.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}, {business.type === "motel" ? s.kind : `seats ${s.seats}`}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </Field>
      )}
      <ConfirmButton
        icon={CalendarX} label="Cancel booking" title={`Cancel ${booking.guest}'s booking?`} action="Cancel booking" busy={cancel.isPending}
        body={"Other callers can then have the space. The guest isn't told, so ring them if they don't know."}
        onConfirm={() => cancel.mutate(booking.id, {
          onSuccess: () => { toast.success("Booking cancelled"); onDone(); },
          onError: (e) => toast.error("Booking not cancelled", { description: reason(e) }),
        })}
      />
    </section>
  );
}

/** For walk-ins and bookings staff take themselves, so the assistant knows the space is gone. */
export function AddBooking({ day, plan }: { day: number; plan?: FloorPlan }) {
  const { business } = useBusiness();
  const { add } = useBookingActions(business);
  const [open, setOpen] = useState(false);
  const motel = business.type === "motel";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus aria-hidden /> Add booking</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a booking</DialogTitle>
          <DialogDescription>For bookings you take yourself. The assistant won&apos;t offer the same space again.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const text = (name: string) => String(f.get(name) ?? "");
            const spot = text("spot");
            add.mutate({
              guest: text("guest").trim(), phone: text("phone"), date: text("date"), time: text("time"), size: Number(text("size")),
              guests: motel ? Number(text("guests")) : null, request: text("request"), spot: spot === NONE ? "" : spot,
            }, {
              onSuccess: () => { setOpen(false); toast.success("Booking added", { description: `${text("guest").trim()}, ${formatDay(Math.round((Date.parse(text("date")) - Date.parse(isoAt(0, 0).slice(0, 10))) / 86_400_000))}` }); },
              onError: (error) => toast.error("Booking not added", { description: reason(error) }),
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Guest's name">{(p) => <Input {...p} name="guest" required maxLength={100} />}</Field>
            <Field label="Phone" hint="Optional">{(p) => <Input {...p} name="phone" type="tel" />}</Field>
            <Field label={motel ? "Arrives" : "Date"}>{(p) => <Input {...p} name="date" type="date" required defaultValue={isoAt(Math.max(0, day), 0).slice(0, 10)} min={isoAt(0, 0).slice(0, 10)} />}</Field>
            {!motel && <Field label="Time">{(p) => <Input {...p} name="time" type="time" required defaultValue="18:00" />}</Field>}
            <Field label={motel ? "Nights" : "Guests"}>{(p) => <Input {...p} name="size" type="number" required min={1} max={500} defaultValue={motel ? 1 : 2} />}</Field>
            {motel && <Field label="Guests">{(p) => <Input {...p} name="guests" type="number" required min={1} max={500} defaultValue={1} />}</Field>}
            {plan && (
              <Field label={spotWord(business.type)}>
                {(p) => (
                  <Select name="spot" defaultValue={NONE}>
                    <SelectTrigger {...p} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Choose for me</SelectItem>
                      {plan.spots.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}, {motel ? s.kind : `seats ${s.seats}`}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </Field>
            )}
          </div>
          <Field label="Special request" hint="Optional">{(p) => <Input {...p} name="request" maxLength={300} />}</Field>
          <DialogFooter><Button type="submit" disabled={add.isPending}>{add.isPending ? "Adding…" : "Add booking"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
