import type { Booking, Business, Call, Language } from "../types";

export interface LiveLine {
  id: string;
  role: "caller" | "ai" | "note";
  text: string;
  /** Still being spoken. */
  partial: boolean;
}

/** A table or room the assistant is checking or booking right now. */
export interface LiveHold {
  callId: string;
  planId: string;
  spotId: string;
  start: number;
  end: number;
  /** As on Booking. */
  day?: number;
  spotLabel?: string;
}

export interface LiveCall {
  id: string;
  businessId: string;
  caller: string;
  language: Language;
  /** Epoch milliseconds. */
  startedAt: number;
  hold?: LiveHold;
  booked?: Booking;
  test?: boolean;
}

/** What the server pushes while calls are in progress. */
export type LiveEvent =
  | { type: "call.started"; call: LiveCall }
  /** A call as it stands now, replacing what was known about it. */
  | { type: "call.updated"; call: LiveCall; lines: LiveLine[] }
  | { type: "transcript.delta"; callId: string; line: LiveLine }
  | { type: "spot.held"; hold: LiveHold }
  | { type: "booking.created"; callId: string; booking: Booking; message: string }
  | { type: "call.ended"; callId: string; record?: Call };

/**
 * Where live events come from: the sample stream in mock-source.ts for the demo, and real-source.ts otherwise.
 */
export interface LiveSource {
  subscribe(business: Business, onEvent: (e: LiveEvent) => void): () => void;
  /** Demo only: start a sample call now. */
  playSample?(businessId: string): void;
}
