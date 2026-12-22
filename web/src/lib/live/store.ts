import type { Booking } from "../types";
import { createMockSource } from "./mock-source";
import type { LiveCall, LiveEvent, LiveHold, LiveLine, LiveSource } from "./types";

/** The made-up calls behind the demo. */
export const demoSource: LiveSource = createMockSource();

export interface LastBooking {
  booking: Booking;
  message: string;
  /** True for a few seconds after the booking, while the map plays its confirmation. */
  fresh: boolean;
}

const NO_LINES: LiveLine[] = [];
let calls: LiveCall[] = [];
let holds: LiveHold[] = [];
let transcripts: Record<string, LiveLine[]> = {};
let lastBooking: LastBooking | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const liveStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  getCalls: () => calls,
  getHolds: () => holds,
  getLastBooking: () => lastBooking,
  getTranscript: (callId: string | null | undefined) => (callId && transcripts[callId]) || NO_LINES,

  apply(e: LiveEvent) {
    switch (e.type) {
      case "call.started":
        calls = [...calls, e.call];
        transcripts = { ...transcripts, [e.call.id]: [] };
        break;
      case "call.updated":
        calls = calls.map((c) => (c.id === e.call.id ? e.call : c));
        holds = [...holds.filter((h) => h.callId !== e.call.id), ...(e.call.hold ? [e.call.hold] : [])];
        transcripts = { ...transcripts, [e.call.id]: e.lines };
        break;
      case "transcript.delta": {
        const lines = transcripts[e.callId] ?? [];
        const i = lines.findIndex((l) => l.id === e.line.id);
        transcripts = { ...transcripts, [e.callId]: i === -1 ? [...lines, e.line] : lines.map((l, j) => (j === i ? e.line : l)) };
        break;
      }
      case "spot.held":
        holds = [...holds, e.hold];
        calls = calls.map((c) => (c.id === e.hold.callId ? { ...c, hold: e.hold } : c));
        break;
      case "booking.created":
        holds = holds.filter((h) => h.callId !== e.callId);
        calls = calls.map((c) => (c.id === e.callId ? { ...c, hold: undefined, booked: e.booking } : c));
        lastBooking = { booking: e.booking, message: e.message, fresh: true };
        setTimeout(() => {
          if (lastBooking?.booking.id !== e.booking.id) return;
          lastBooking = { ...lastBooking, fresh: false };
          notify();
        }, 3000);
        break;
      case "call.ended":
        calls = calls.filter((c) => c.id !== e.callId);
        holds = holds.filter((h) => h.callId !== e.callId);
        break;
    }
    notify();
  },

  /** A note the owner typed into the assist box, shown in the transcript. */
  addNote(callId: string, text: string) {
    const lines = transcripts[callId] ?? [];
    transcripts = { ...transcripts, [callId]: [...lines, { id: `${callId}-note-${lines.length}`, role: "note", text, partial: false }] };
    notify();
  },

  reset() {
    calls = [];
    holds = [];
    transcripts = {};
    lastBooking = null;
    notify();
  },
};
