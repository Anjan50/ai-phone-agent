/**
 * Every read and write the screens make goes through this file.
 * Today each function answers from sample data. To go live, keep the signatures
 * and replace the bodies with fetch() calls to the backend.
 */
import { businesses } from "./mock/businesses";
import { db, mockControls } from "./mock/db";
import { floorPlans } from "./mock/floor-plans";
import type { PreviewData } from "./preview-types";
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

export const saveSettings = (next: Settings): Promise<Settings> =>
  respond(() => {
    db.settings = db.settings.map((s) => (s.businessId === next.businessId ? structuredClone(next) : s));
    return next;
  });

/** Data for the features that are screens only so far. Split into real endpoints as each one is built. */
export const fetchPreview = (businessId: string): Promise<PreviewData> =>
  respond(() => {
    const found = db.previews.find((p) => p.businessId === businessId);
    if (!found) throw new Error("No preview data for this business");
    return found;
  });

/** Stub: keeps a change to a preview feature until the page is reloaded. */
export function savePreview(next: PreviewData): void {
  db.previews = db.previews.map((p) => (p.businessId === next.businessId ? next : p));
}

/** Stub: tell the assistant a fact while it is on a call. */
export async function sendAssist(callId: string, text: string): Promise<{ ok: true }> {
  await pause(300);
  console.info(`[stub] assist for ${callId}: ${text}`);
  return { ok: true };
}

/** Stub: sign in. Accepts anything that passes the form's own checks. */
export async function signIn(email: string, password: string): Promise<{ ok: true }> {
  await pause(700);
  void email;
  void password;
  return { ok: true };
}

/** Stub: play a short sample of a voice. Resolves when the sample would have finished. */
export async function previewVoice(voiceId: string): Promise<void> {
  console.info(`[stub] preview voice ${voiceId}`);
  await pause(2400);
}
