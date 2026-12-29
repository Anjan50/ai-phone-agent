export type BusinessType = "restaurant" | "motel";
export type Language = "en" | "es";
export type Outcome = "booked" | "ordered" | "info" | "transferred" | "saved" | "dropped";
export type SpotStatus = "free" | "reserved" | "pending" | "live";

export interface Business {
  id: string;
  /** A made-up location from the demo. Real ones come from the signed-in account. */
  demo?: boolean;
  name: string;
  type: BusinessType;
  city: string;
  timezone: string;
  phone: string;
  /** Just signed up: no calls or bookings yet. Drives the first-run screens. */
  isNew?: boolean;
  /** Test calls can be spoken: the server has free speech of its own. */
  talk?: boolean;
}

export interface TranscriptLine {
  id: string;
  role: "caller" | "ai" | "note";
  text: string;
  /** Seconds into the call. */
  at: number;
}

export interface Call {
  id: string;
  businessId: string;
  startedAt: string;
  caller: string;
  language: Language;
  outcome: Outcome;
  durationSec: number;
  summary: string;
  transcript: TranscriptLine[];
  /** Staff could not pick up, so the assistant did. Feeds the "missed calls saved" number. */
  rescued?: boolean;
  /** Real calls only: when it happened, ready to show, and where the recording is. */
  when?: string;
  recordingUrl?: string | null;
  /** Made with "Test your assistant" or the simulator, not by a caller. */
  test?: boolean;
  /** The recording and transcript were deleted because they passed the age limit in Settings. */
  wiped?: boolean;
}

/** `start`/`end` are minutes after midnight for a restaurant, and days from today for a motel. */
export interface Booking {
  id: string;
  businessId: string;
  planId: string;
  spotId: string;
  guest: string;
  phone: string;
  size: number;
  start: number;
  end: number;
  status: "confirmed" | "pending";
  request?: string;
  callId?: string;
  source: "call" | "staff";
  /** Restaurants: days from today. Left out means today. */
  day?: number;
  /** Real bookings only: the table or room as the owner named it, and "" as `spotId` until one is given. */
  spotLabel?: string;
  test?: boolean;
}

/** A table or a room. x/y are the centre, in metres from the top-left corner. */
export interface Spot {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  d: number;
  shape: "round" | "rect";
  seats: number;
  kind?: string;
}

export interface Decor {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  d: number;
  kind: "bar" | "office" | "parking" | "entrance" | "planter";
}

export interface FloorPlan {
  id: string;
  businessId: string;
  name: string;
  kind: BusinessType;
  width: number;
  depth: number;
  spots: Spot[];
  decor: Decor[];
  /** Restaurants: the hours the time slider covers, in minutes after midnight. */
  open?: number;
  close?: number;
}

export interface Period { open: string; close: string }
export interface Offer { id: string; title: string; when: string; says: string; price: number; on: boolean }
/** A table, or a room with its type. */
export interface SpotSetting { name: string; seats: number; kind: string }
export interface MenuItem { name: string; price: number }

export interface Settings {
  businessId: string;
  profile: { name: string; type: BusinessType; address: string; timezone: string; phone: string };
  /** `more` holds further opening times on the same day, such as dinner after a break. */
  hours: (Period & { day: string; closed: boolean; more?: Period[] })[];
  knowledge: { id: string; title: string; detail: string }[];
  /** Voices the owner can choose. Empty when whoever runs the service has picked one. */
  voices: { id: string; name: string; note: string }[];
  voice: { voiceId: string; defaultLanguage: Language; spanish: boolean };
  handling: { mode: "staff-first" | "always-ai"; ringDelay: number; ringsAtCarrier?: boolean; transferNumber: string; notifyNumber: string; maxMinutes: number };
  disclosure: { recordCalls: boolean; recordingNotice: boolean; aiDisclosure: boolean; keepDays: number };
  spots: SpotSetting[];
  offers: Offer[];
  menu: MenuItem[];
}
