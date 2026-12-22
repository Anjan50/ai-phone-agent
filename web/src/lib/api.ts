/**
 * Sample data for the demo. hooks/use-data.ts asks here for a made-up business, and backend.ts for a real one.
 */
import { businesses } from "./mock/businesses";
import { db, mockControls } from "./mock/db";
import { followUps } from "./mock/follow-ups";
import { floorPlans } from "./mock/floor-plans";
import type { FollowUp, SettingsPatch } from "./backend";
import type { Insights, PreviewData } from "./preview-types";
import type { Booking, Business, Call, FloorPlan, Settings } from "./types";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function respond<T>(value: () => T): Promise<T> {
  await pause(mockControls.delayMs);
  if (mockControls.failLoads) throw new Error("Sample failure switched on from the Demo menu");
  return value();
}

export const fetchBusinesses = (): Promise<Business[]> => respond(() => businesses);

export const fetchCalls = (businessId: string): Promise<Call[]> =>
  respond(() => db.calls.filter((c) => c.businessId === businessId));

export const fetchBookings = (businessId: string): Promise<Booking[]> =>
  respond(() => db.bookings.filter((b) => b.businessId === businessId));

export const fetchFloorPlans = (businessId: string): Promise<FloorPlan[]> =>
  respond(() => floorPlans.filter((p) => p.businessId === businessId));

export const fetchSettings = (businessId: string): Promise<Settings> =>
  respond(() => {
    const found = db.settings.find((s) => s.businessId === businessId);
    if (!found) throw new Error("No settings for this business");
    return structuredClone(found);
  });

export const saveSettings = (businessId: string, patch: SettingsPatch): Promise<Settings> =>
  respond(() => {
    db.settings = db.settings.map((s) => (s.businessId === businessId ? structuredClone({ ...s, ...patch }) : s));
    return structuredClone(db.settings.find((s) => s.businessId === businessId)!);
  });

export const fetchInsights = (business: Business): Promise<Insights> =>
  respond(() => {
    const calls = db.calls.filter((c) => c.businessId === business.id);
    const booked = db.bookings.filter((b) => b.businessId === business.id && b.callId);
    const { busy, gaps } = db.previews.find((p) => p.businessId === business.id)!;
    return {
      busy, gaps, calls: calls.length, saved: calls.filter((c) => c.rescued).length, seconds: calls.reduce((n, c) => n + c.durationSec, 0),
      units: booked.reduce((n, b) => n + (business.type === "motel" ? b.end - b.start : b.size), 0),
    };
  });

/** Guests, texts, orders, offers and questions of a made-up business. */
export const fetchPreview = (businessId: string): Promise<PreviewData> =>
  respond(() => {
    const found = db.previews.find((p) => p.businessId === businessId);
    if (!found) throw new Error("No preview data for this business");
    return found;
  });

/** Keeps a change until the page is reloaded. */
export function savePreview(next: PreviewData): void {
  db.previews = db.previews.map((p) => (p.businessId === next.businessId ? next : p));
}

export const fetchFollowUps = (businessId: string): Promise<FollowUp[]> => respond(() => followUps[businessId] ?? []);

/** Kept until the page is reloaded. */
export async function setFollowUpDone(id: string, done: boolean): Promise<{ id: string; done: boolean }> {
  for (const list of Object.values(followUps)) for (const f of list) if (f.id === id) f.done = done;
  return { id, done };
}

export const fetchCall = (id: string): Promise<Call> =>
  respond(() => {
    const found = db.calls.find((c) => c.id === id);
    if (!found) throw new Error("No such call");
    return found;
  });
