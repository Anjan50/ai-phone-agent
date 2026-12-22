"use client";

import { useState } from "react";
import { statusLabel, type SpotView } from "@/lib/floor";
import { formatBookingWhen, partyLabel, spotWord } from "@/lib/format";
import type { FloorPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

const fill: Record<SpotView["status"], string> = {
  free: "var(--free)", reserved: "var(--ok)", pending: "var(--pending)", live: "var(--live)",
};

export function describeSpot(v: SpotView, kind: FloorPlan["kind"]): string {
  const base = `${spotWord(kind)} ${v.spot.label}, ${kind === "motel" ? v.spot.kind : `seats ${v.spot.seats}`}, ${statusLabel[v.status].toLowerCase()}`;
  if (v.booking) return `${base}: ${v.booking.guest}, ${partyLabel(v.booking, kind).toLowerCase()}, ${formatBookingWhen(v.booking, kind)}`;
  return base;
}

/**
 * The flat floor plan. Used on phones, when the device asks for less motion, as the
 * dashboard thumbnail, and whenever 3D is not available. Every table or room is a real button.
 */
export function FloorMap2D({ plan, views, selectedId, onSelect, poppedId, className, interactive = true, labelled = true }: {
  plan: FloorPlan;
  views: SpotView[];
  selectedId?: string | null;
  onSelect?: (spotId: string) => void;
  /** The spot that was just booked on a live call. Plays the confirmation once. */
  poppedId?: string | null;
  className?: string;
  interactive?: boolean;
  labelled?: boolean;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const pad = 0.6;
  const hovered = views.find((v) => v.spot.id === hover);

  return (
    <div className={cn("relative", className)}>
      <svg
        viewBox={`${-pad} ${-pad} ${plan.width + pad * 2} ${plan.depth + pad * 2}`}
        className="block h-auto w-full"
        role={interactive ? "group" : "img"}
        aria-label={`${plan.name} floor plan`}
      >
        <rect x={0} y={0} width={plan.width} height={plan.depth} rx={0.5} fill="var(--card)" stroke="var(--border)" strokeWidth={0.06} />
        {plan.decor.map((d) => (
          <g key={d.id}>
            <rect
              x={d.x - d.w / 2} y={d.y - d.d / 2} width={d.w} height={d.d} rx={0.2}
              fill={d.kind === "parking" ? "none" : "var(--muted)"}
              stroke="var(--border)" strokeWidth={0.05} strokeDasharray={d.kind === "parking" ? "0.3 0.25" : undefined}
            />
            {labelled && d.w * d.d > 1.2 && (
              <text
                x={d.x} y={d.y} textAnchor="middle" dominantBaseline="central" fontSize={0.42} fill="var(--muted-foreground)"
                transform={d.d > d.w * 1.5 ? `rotate(-90 ${d.x} ${d.y})` : undefined}
              >
                {d.label}
              </text>
            )}
          </g>
        ))}
        {views.map((v) => {
          const { spot, status } = v;
          const selected = selectedId === spot.id;
          const popped = poppedId === spot.id;
          const common = {
            fill: fill[status],
            stroke: selected ? "var(--primary)" : "transparent",
            strokeWidth: 0.14,
            style: { transition: "fill 300ms ease" },
          };
          const text = status === "free" ? "var(--foreground)" : "#fff";
          return (
            <g
              key={spot.id}
              role={interactive ? "button" : undefined}
              tabIndex={interactive ? 0 : undefined}
              aria-label={interactive ? describeSpot(v, plan.kind) : undefined}
              aria-pressed={interactive ? selected : undefined}
              className={cn(interactive && "cursor-pointer outline-none [&:focus-visible>.ring]:opacity-100")}
              onClick={interactive ? () => onSelect?.(spot.id) : undefined}
              onKeyDown={interactive ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect?.(spot.id); } } : undefined}
              onPointerEnter={interactive ? () => setHover(spot.id) : undefined}
              onPointerLeave={interactive ? () => setHover((h) => (h === spot.id ? null : h)) : undefined}
              onFocus={interactive ? () => setHover(spot.id) : undefined}
              onBlur={interactive ? () => setHover((h) => (h === spot.id ? null : h)) : undefined}
            >
              {status === "live" && (
                <circle cx={spot.x} cy={spot.y} r={Math.max(spot.w, spot.d) * 0.62} fill="none" stroke="var(--live)" strokeWidth={0.1} className="map-pulse" />
              )}
              <g className={popped ? "map-pop" : undefined} style={{ transformOrigin: `${spot.x}px ${spot.y}px` }}>
                {spot.shape === "round" ? (
                  <circle cx={spot.x} cy={spot.y} r={spot.w / 2} {...common} />
                ) : (
                  <rect x={spot.x - spot.w / 2} y={spot.y - spot.d / 2} width={spot.w} height={spot.d} rx={plan.kind === "motel" ? 0.18 : 0.22} {...common} />
                )}
                {labelled && (
                  <text
                    x={spot.x} y={spot.y} textAnchor="middle" dominantBaseline="central" fontWeight={600}
                    fontSize={plan.kind === "motel" ? 0.68 : 0.46} fill={text} style={{ transition: "fill 300ms ease", pointerEvents: "none" }}
                  >
                    {spot.label}
                  </text>
                )}
              </g>
              <rect
                className="ring opacity-0" x={spot.x - spot.w / 2 - 0.16} y={spot.y - spot.d / 2 - 0.16} width={spot.w + 0.32} height={spot.d + 0.32}
                rx={spot.shape === "round" ? spot.w : 0.3} fill="none" stroke="var(--ring)" strokeWidth={0.1}
              />
            </g>
          );
        })}
      </svg>
      {interactive && hovered && (
        <div
          role="presentation"
          className="pointer-events-none absolute z-10 w-max max-w-56 -translate-x-1/2 -translate-y-full rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-lift"
          style={{
            left: `${((hovered.spot.x + pad) / (plan.width + pad * 2)) * 100}%`,
            top: `calc(${((hovered.spot.y - hovered.spot.d / 2 + pad) / (plan.depth + pad * 2)) * 100}% - 6px)`,
          }}
        >
          <SpotTip view={hovered} kind={plan.kind} />
        </div>
      )}
    </div>
  );
}

/** What you see when you point at a table or room. Shared by the flat and 3D maps. */
export function SpotTip({ view, kind }: { view: SpotView; kind: FloorPlan["kind"] }) {
  const { spot, status, booking, next } = view;
  return (
    <>
      <p className="font-semibold">
        {spotWord(kind)} {spot.label}
        <span className="font-normal text-muted-foreground"> {kind === "motel" ? spot.kind : `seats ${spot.seats}`}</span>
      </p>
      {booking ? (
        <p className="text-muted-foreground">
          {booking.guest}, {partyLabel(booking, kind).toLowerCase()}, {formatBookingWhen(booking, kind)}
          {booking.status === "pending" && " (pending)"}
        </p>
      ) : status === "live" ? (
        <p className="text-live-ink">The assistant is booking this now</p>
      ) : (
        <p className="text-muted-foreground">{next ? `Free until ${formatBookingWhen(next, kind).split(",")[0]}` : "Free"}</p>
      )}
    </>
  );
}
