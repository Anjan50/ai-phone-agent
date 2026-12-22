"use client";

import { StatusDot } from "@/components/app/chips";
import { countByStatus, statusLabel, type SpotView } from "@/lib/floor";
import { formatBookingWhen, partyLabel, spotWord } from "@/lib/format";
import type { FloorPlan, SpotStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const order: SpotStatus[] = ["live", "reserved", "pending", "free"];

/** The same information as the map, as a plain list. Nothing depends on the 3D view alone. */
export function SpotList({ plan, views, selectedId, onSelect, className }: {
  plan: FloorPlan; views: SpotView[]; selectedId?: string | null; onSelect: (spotId: string) => void; className?: string;
}) {
  const counts = countByStatus(views);
  return (
    <div className={className}>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Summary">
        {order.filter((s) => counts[s] > 0 || s === "reserved" || s === "free").map((s) => (
          <li key={s} className="inline-flex items-center gap-1.5">
            <StatusDot status={s} className={s === "live" ? "animate-none" : undefined} />
            <span><span className="font-semibold text-foreground tabular-nums">{counts[s]}</span> {statusLabel[s].toLowerCase()}</span>
          </li>
        ))}
      </ul>
      <ul className="mt-3 divide-y rounded-xl border" aria-label={`${plan.name}: ${spotWord(plan.kind).toLowerCase()}s`}>
        {views.map((v) => {
          const { spot, status, booking, next } = v;
          const selected = selectedId === spot.id;
          return (
            <li key={spot.id}>
              <button
                type="button"
                onClick={() => onSelect(spot.id)}
                aria-pressed={selected}
                className={cn(
                  "flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm outline-none transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  selected && "bg-brand-soft hover:bg-brand-soft",
                )}
              >
                <StatusDot status={status} />
                <span className="w-[4.5rem] shrink-0 font-medium">
                  {spotWord(plan.kind)} {spot.label}
                </span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {booking ? (
                    <>
                      <span className="text-foreground">{booking.guest}</span>, {partyLabel(booking, plan.kind).toLowerCase()}
                    </>
                  ) : status === "live" ? (
                    <span className="text-live-ink">Being booked now</span>
                  ) : next ? (
                    `Free until ${formatBookingWhen(next, plan.kind).split(",")[0]}`
                  ) : (
                    `Free, ${plan.kind === "motel" ? spot.kind?.toLowerCase() : `seats ${spot.seats}`}`
                  )}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {booking ? (plan.kind === "restaurant" ? formatBookingWhen(booking, plan.kind) : `${booking.end - booking.start}n`) : ""}
                  <span className="sr-only">, {statusLabel[status]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
