import type { Booking, Call, Language } from "../types";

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
}

/** What the server pushes while calls are in progress. */
export type LiveEvent =
  | { type: "call.started"; call: LiveCall }
  | { type: "transcript.delta"; callId: string; line: LiveLine }
  | { type: "spot.held"; hold: LiveHold }
  | { type: "booking.created"; callId: string; booking: Booking; message: string }
  | { type: "call.ended"; callId: string; record: Call };

/**
 * Where live events come from. The sample stream in mock-source.ts implements this today;
 * a WebSocket or SSE client implementing the same two methods replaces it.
 */
export interface LiveSource {
  subscribe(businessId: string, onEvent: (e: LiveEvent) => void): () => void;
  /** Demo only: start a sample call now. */
  playSample?(businessId: string): void;
}
