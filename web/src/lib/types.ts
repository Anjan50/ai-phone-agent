export type BusinessType = "restaurant" | "motel";
export type Language = "en" | "es";
export type Outcome = "booked" | "info" | "transferred" | "saved" | "dropped";
export type SpotStatus = "free" | "reserved" | "pending" | "live";

export interface Business {
  id: string;
  /** The same location in the backend. Without it, features that use real data have nothing to show. */
  slug?: string;
  name: string;
  type: BusinessType;
  city: string;
  timezone: string;
  phone: string;
  /** Just signed up: no calls or bookings yet. Drives the first-run screens. */
  isNew?: boolean;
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
}

export interface Settings {
  businessId: string;
  profile: { name: string; type: BusinessType; address: string; timezone: string; phone: string };
  hours: { day: string; open: string; close: string; closed: boolean }[];
  knowledge: { id: string; title: string; detail: string }[];
  voice: { voiceId: string; defaultLanguage: Language; spanish: boolean };
  handling: { mode: "staff-first" | "always-ai"; ringDelay: number; transferNumber: string; maxMinutes: number };
  disclosure: { recordCalls: boolean; recordingNotice: boolean; aiDisclosure: boolean };
}
