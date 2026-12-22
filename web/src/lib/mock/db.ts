import type { PreviewData } from "../preview-types";
import type { Booking, Call, Settings } from "../types";
import { bookings } from "./bookings";
import { calls } from "./calls";
import { previews } from "./previews";
import { settings } from "./settings";

/** In-memory stand-in for the backend. Lives for the browser session only. */
export const db: { calls: Call[]; bookings: Booking[]; settings: Settings[]; previews: PreviewData[] } = {
  calls: [...calls],
  bookings: [...bookings],
  settings: settings.map((s) => structuredClone(s)),
  previews: previews.map((p) => structuredClone(p)),
};

/** Demo switches, set from the Demo menu in the top bar. */
export const mockControls = { failLoads: false, delayMs: 550 };
