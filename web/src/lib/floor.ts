import type { LiveHold } from "./live/types";
import type { Booking, FloorPlan, Spot, SpotStatus } from "./types";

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
export function scrubRange(kind: FloorPlan["kind"]) {
  return kind === "restaurant" ? { min: 11 * 60, max: 22 * 60 + 30, step: 15 } : { min: 0, max: 13, step: 1 };
}
