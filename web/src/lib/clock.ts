import { MOCK_NOW_MINUTES, MOCK_TODAY } from "./mock/clock";

/** The time zone to read the real clock in, or null for the demo's fixed moment. */
let zone: string | null = null;
/** Called when a location is opened, before any screen draws. */
export const setClock = (timeZone: string | null) => { zone = timeZone; };

/** A moment as the wall clock at the business, "2026-12-22T19:12:00". */
export const wallClock = (at: Date, timeZone: string) => at.toLocaleString("sv-SE", { timeZone }).replace(" ", "T");

/** Today's date at the business, as YYYY-MM-DD. */
export const today = () => (zone ? wallClock(new Date(), zone).slice(0, 10) : MOCK_TODAY);
/** Minutes after midnight at the business, right now. */
export const nowMinutes = () => {
  if (!zone) return MOCK_NOW_MINUTES;
  const now = wallClock(new Date(), zone);
  return Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16));
};
