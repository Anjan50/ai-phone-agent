import type { LiveHold } from "./live/types";
import type { Booking, FloorPlan, Settings, Spot, SpotStatus } from "./types";

export interface SpotView {
  spot: Spot;
  status: SpotStatus;
  /** The booking that covers the chosen moment, if any. */
  booking?: Booking;
  /** The next booking after the chosen moment, for free spots. */
  next?: Booking;
}

/** What every table or room on a plan looks like at one moment. */
export function viewPlan(plan: FloorPlan, bookings: Booking[], holds: LiveHold[], at: number): SpotView[] {
  return plan.spots.map((spot) => {
    const mine = bookings.filter((b) => b.planId === plan.id && b.spotId === spot.id).sort((a, b) => a.start - b.start);
    const booking = mine.find((b) => b.start <= at && at < b.end);
    const held = holds.some((h) => h.planId === plan.id && h.spotId === spot.id && h.start <= at && at < h.end);
    const status: SpotStatus = booking ? (booking.status === "pending" ? "pending" : "reserved") : held ? "live" : "free";
    return { spot, status, booking, next: booking ? undefined : mine.find((b) => b.start > at) };
  });
}

export const statusLabel: Record<SpotStatus, string> = {
  free: "Free",
  reserved: "Reserved",
  pending: "Pending",
  live: "Being booked now",
};

export const countByStatus = (views: SpotView[]) =>
  views.reduce<Record<SpotStatus, number>>((acc, v) => ({ ...acc, [v.status]: acc[v.status] + 1 }), { free: 0, reserved: 0, pending: 0, live: 0 });

/** The range the time scrubber covers: minutes of the day for tables, days from today for rooms. */
export function scrubRange({ kind, open = 11 * 60, close = 22 * 60 + 30 }: Pick<FloorPlan, "kind" | "open" | "close">) {
  return kind === "restaurant" ? { min: open, max: close, step: 15 } : { min: 0, max: 13, step: 1 };
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

/** A map of the owner's tables or rooms in tidy rows. It shows what is taken, not where things really stand. */
export function planFrom({ businessId, profile, spots, hours }: Settings): FloorPlan[] {
  if (!spots.length) return [];
  const motel = profile.type === "motel";
  const [cellW, cellD] = motel ? [2.75, 3.5] : [2.8, 2.5];
  const columns = Math.min(motel ? 10 : 7, Math.max(3, Math.ceil(Math.sqrt(spots.length * 1.6))));
  const periods = hours.filter((h) => !h.closed).flatMap((h) => [h, ...(h.more ?? [])]);
  const opens = periods.map((p) => minutes(p.open));
  const closes = periods.map((p) => (minutes(p.close) <= minutes(p.open) ? 1440 : minutes(p.close)));
  return [{
    id: "all", businessId, name: motel ? "Rooms" : "Tables", kind: profile.type, decor: [],
    width: columns * cellW + 0.6, depth: Math.ceil(spots.length / columns) * cellD + 0.6,
    open: periods.length ? Math.floor(Math.min(...opens) / 60) * 60 : undefined,
    close: periods.length ? Math.max(...closes) - 15 : undefined,
    spots: spots.map((s, i) => ({
      id: s.name, label: s.name, seats: s.seats, kind: s.kind || (motel ? "Room" : undefined),
      x: 0.3 + cellW * ((i % columns) + 0.5), y: 0.3 + cellD * (Math.floor(i / columns) + 0.5),
      shape: !motel && s.seats <= 4 ? "round" as const : "rect" as const,
      w: motel ? 2.45 : s.seats > 4 ? 2.1 : s.seats > 2 ? 1.3 : 0.95, d: motel ? 3 : s.seats > 4 ? 1.1 : s.seats > 2 ? 1.3 : 0.95,
    })),
  }];
}
