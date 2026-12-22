import { today } from "./clock";
import type { Booking, BusinessType, Language, Outcome } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_MS = 86_400_000;

const utc = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

/** 1200 -> "8:00 PM" */
export function formatClock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Timestamps are the business's wall clock ("2026-12-22T19:12:00"), so no timezone maths here. */
export const minutesOf = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
export const dayOffsetOf = (iso: string) => Math.round((utc(iso.slice(0, 10)) - utc(today())) / DAY_MS);

export function isoAt(dayOffset: number, minutes: number): string {
  const d = new Date(utc(today()) + dayOffset * DAY_MS);
  const ymd = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  return `${ymd}T${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;
}

/** 0 -> "Tue, Dec 22" */
export function formatDay(dayOffset: number, opts: { weekday?: boolean } = { weekday: true }): string {
  const d = new Date(utc(today()) + dayOffset * DAY_MS);
  const date = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  return opts.weekday ? `${DAYS[d.getUTCDay()]}, ${date}` : date;
}

export function formatDayRelative(dayOffset: number): string {
  if (dayOffset === 0) return "Today";
  if (dayOffset === -1) return "Yesterday";
  if (dayOffset === 1) return "Tomorrow";
  return formatDay(dayOffset);
}

export const formatCallTime = (iso: string) => `${formatDayRelative(dayOffsetOf(iso))}, ${formatClock(minutesOf(iso))}`;

/** 161 -> "2:41" */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** 161 -> "2 min 41 sec" */
export function formatDurationWords(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} sec`;
  return s % 60 === 0 ? `${s / 60} min` : `${Math.floor(s / 60)} min ${s % 60} sec`;
}

export const languageName: Record<Language, string> = { en: "English", es: "Spanish" };

export const outcomeLabel: Record<Outcome, string> = {
  booked: "Booked",
  ordered: "Order taken",
  info: "Answered",
  transferred: "Transferred",
  saved: "Missed call saved",
  dropped: "Hung up",
};

export const spotWord = (type: BusinessType) => (type === "motel" ? "Room" : "Table");
/** "Table 7", "Patio table 2" in the demo, or the owner's own name for it. "" when none is given yet. */
export function spotTitle(type: BusinessType, b: { spotId: string; spotLabel?: string }): string {
  if (b.spotLabel !== undefined) return b.spotLabel && `${spotWord(type)} ${b.spotLabel}`;
  return `${b.spotId.startsWith("P") ? "Patio table" : spotWord(type)} ${b.spotId.replace(/^[A-Z]/, "")}`;
}

export const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "8:00 PM" for a table, "Tonight, 2 nights" for a room. */
export function formatBookingWhen(b: Booking, type: BusinessType): string {
  if (type === "restaurant") return formatClock(b.start);
  const from = b.start === 0 ? "Tonight" : b.start < 0 ? `Since ${formatDay(b.start, { weekday: false })}` : formatDay(b.start);
  return `${from}, ${plural(b.end - b.start, "night")}`;
}

export const partyLabel = (b: Booking, type: BusinessType) =>
  type === "restaurant" ? `Party of ${b.size}` : plural(b.size, "guest");
