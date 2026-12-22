import { nowMinutes } from "../clock";
import { formatClock, isoAt, plural } from "../format";
import { greetings } from "../mock/calls";
import { db } from "../mock/db";
import { floorPlans } from "../mock/floor-plans";
import type { Booking, Language, Outcome } from "../types";
import type { LiveEvent, LiveSource } from "./types";

type Step =
  | { say: "caller" | "ai"; text: string }
  | { hold: true }
  | { book: true }
  | { wait: number };

interface Script {
  caller: string;
  language: Language;
  outcome: Outcome;
  summary: string;
  steps: Step[];
  booking?: Omit<Booking, "id" | "callId">;
  toast?: string;
}

const WORD_MS = 85;
const GAP_MS = 750;
let seq = 0;

const isFree = (planId: string, spotId: string, start: number, end: number) =>
  !db.bookings.some((b) => b.planId === planId && b.spotId === spotId && b.start < end && start < b.end);

const tableVariants = [
  { spot: "T12", plan: "cv-dining", start: 20 * 60, guest: "Maya Thompson", size: 4, ask: "Hi, do you have a table for four tonight around eight?", request: "One gluten-free guest", extra: "One of us is gluten-free." },
  { spot: "T9", plan: "cv-dining", start: 20 * 60 + 30, guest: "Daniel Okoye", size: 3, ask: "Hello, could I get a table for three at eight thirty tonight?", request: "High chair needed", extra: "We'll need a high chair, please." },
  { spot: "P5", plan: "cv-patio", start: 20 * 60, guest: "Rosa Delgado", size: 4, ask: "Hi, is there a patio table for four at eight?", request: "Celebrating an anniversary", extra: "It's our anniversary." },
];
const roomVariants = [
  { spot: "R107", nights: 2, guest: "James Carter", size: 2, kind: "king", ask: "Hi, do you have a room for two nights starting tonight?", request: "Quiet room if possible", extra: "A quiet room if you can." },
  { spot: "R114", nights: 1, guest: "Nina Alvarez", size: 3, kind: "two-queen room", ask: "Hello, I need a room for three people, just tonight.", request: "Extra towels", extra: "Could we get extra towels?" },
  { spot: "R110", nights: 2, guest: "Peter Lund", size: 2, kind: "two-queen room", ask: "Do you have anything for tonight and tomorrow night?", request: "Early check-in if possible", extra: "We might arrive a little early." },
];
const words = ["zero", "one", "two", "three", "four", "five", "six"];

function tableScript(businessId: string, round: number): Script | null {
  const v = tableVariants[round];
  if (!v) return null;
  const end = v.start + 90;
  if (!isFree(v.plan, v.spot, v.start, end)) return null;
  const label = floorPlans.find((p) => p.id === v.plan)?.spots.find((s) => s.id === v.spot)?.label ?? v.spot;
  const table = v.plan === "cv-patio" ? `Patio table ${label}` : `Table ${label}`;
  const when = formatClock(v.start);
  const first = v.guest.split(" ")[0];
  return {
    caller: `+1 (520) 555-01${String(20 + round * 7).padStart(2, "0")}`,
    language: "en",
    outcome: "booked",
    summary: `Booked ${table} for ${when}, party of ${v.size}, under ${v.guest}. ${v.request}.`,
    toast: `${table} booked for ${when}, party of ${v.size}`,
    booking: {
      businessId, planId: v.plan, spotId: v.spot, guest: v.guest, phone: `+1 (520) 555-01${String(20 + round * 7).padStart(2, "0")}`,
      size: v.size, start: v.start, end, status: "confirmed", request: v.request, source: "call",
    },
    steps: [
      { say: "ai", text: greetings["casa-verde"].en },
      { say: "caller", text: v.ask },
      { say: "ai", text: `Let me check tonight at ${when} for ${words[v.size]}.` },
      { hold: true },
      { wait: 1500 },
      { say: "ai", text: `Yes, I can do ${when}. Can I get a name for the booking?` },
      { say: "caller", text: `It's ${v.guest}.` },
      { say: "ai", text: `Thanks, ${first}. Any allergies or special requests?` },
      { say: "caller", text: v.extra },
      { say: "ai", text: `Noted. You're booked: ${table} tonight at ${when}, party of ${words[v.size]}, under ${v.guest}. I'll text a confirmation to this number.` },
      { book: true },
      { say: "caller", text: "Perfect, thank you!" },
      { say: "ai", text: "You're welcome. See you tonight!" },
    ],
  };
}

function roomScript(businessId: string, round: number): Script | null {
  const v = roomVariants[round];
  if (!v || !isFree("dr-rooms", v.spot, 0, v.nights)) return null;
  const label = v.spot.slice(1);
  const nights = plural(v.nights, "night");
  const first = v.guest.split(" ")[0];
  return {
    caller: `+1 (520) 555-01${String(23 + round * 6).padStart(2, "0")}`,
    language: "en",
    outcome: "booked",
    summary: `Booked Room ${label} for tonight, ${nights}, under ${v.guest}. ${v.request}.`,
    toast: `Room ${label} booked for tonight, ${nights}`,
    booking: {
      businessId, planId: "dr-rooms", spotId: v.spot, guest: v.guest, phone: `+1 (520) 555-01${String(23 + round * 6).padStart(2, "0")}`,
      size: v.size, start: 0, end: v.nights, status: "confirmed", request: v.request, source: "call",
    },
    steps: [
      { say: "ai", text: greetings["desert-rose"].en },
      { say: "caller", text: v.ask },
      { say: "ai", text: `Let me check tonight for ${nights}.` },
      { hold: true },
      { wait: 1500 },
      { say: "ai", text: `Yes, I have a ${v.kind}. What name is the booking under?` },
      { say: "caller", text: `${v.guest}.` },
      { say: "ai", text: `Thanks, ${first}. Anything I should note for the front desk?` },
      { say: "caller", text: v.extra },
      { say: "ai", text: `Noted. You're booked: Room ${label}, tonight for ${nights}, under ${v.guest}. Check-in is from 3 PM, and I'll text a confirmation.` },
      { book: true },
      { say: "caller", text: "Great, thanks." },
      { say: "ai", text: "You're welcome. See you soon!" },
    ],
  };
}

const sideCalls: Record<string, Script[]> = {
  "casa-verde": [
    {
      caller: "+1 (520) 555-0163", language: "es", outcome: "info",
      summary: "Asked in Spanish how late the kitchen is open and whether there is parking.",
      steps: [
        { say: "ai", text: greetings["casa-verde"].es },
        { say: "caller", text: "Hola, ¿hasta qué hora está abierta la cocina hoy?" },
        { say: "ai", text: "La cocina recibe pedidos hasta las 9:30 de la noche, y el bar sigue abierto hasta las 11." },
        { say: "caller", text: "¿Y tienen estacionamiento?" },
        { say: "ai", text: "Sí, hay un estacionamiento gratuito detrás del edificio, con entrada por la calle Cuarta." },
        { say: "caller", text: "Perfecto, muchas gracias." },
        { say: "ai", text: "Con gusto. ¡Los esperamos!" },
      ],
    },
    {
      caller: "+1 (520) 555-0174", language: "en", outcome: "transferred",
      summary: "Asked to book the whole patio for a rehearsal dinner. Transferred to the manager.",
      steps: [
        { say: "ai", text: greetings["casa-verde"].en },
        { say: "caller", text: "Hi, I'd like to rent the whole patio for a rehearsal dinner in March." },
        { say: "ai", text: "Congratulations! Private events are planned by our manager, so I'll transfer you now for dates and pricing." },
        { say: "caller", text: "That works, thank you." },
        { say: "ai", text: "One moment while I connect you." },
      ],
    },
  ],
  "desert-rose": [
    {
      caller: "+1 (520) 555-0181", language: "es", outcome: "info",
      summary: "Asked in Spanish about check-out time and late check-out. Told them 11 AM, or 1 PM for $15.",
      steps: [
        { say: "ai", text: greetings["desert-rose"].es },
        { say: "caller", text: "Hola, ¿a qué hora es la salida mañana?" },
        { say: "ai", text: "La salida es a las 11 de la mañana. Si necesita más tiempo, puede quedarse hasta la 1 de la tarde por 15 dólares." },
        { say: "caller", text: "Muy bien, gracias." },
        { say: "ai", text: "Con gusto. ¡Que descanse!" },
      ],
    },
  ],
};

function play(businessId: string, script: Script, emit: (e: LiveEvent) => void, timers: Set<ReturnType<typeof setTimeout>>, onDone: () => void) {
  const callId = `live-${++seq}`;
  const startedAt = Date.now();
  let line = 0;
  let t = 0;
  const later = (ms: number, fn: () => void) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };
  const transcript: { role: "caller" | "ai"; text: string }[] = [];
  let bookingId: string | undefined;

  emit({ type: "call.started", call: { id: callId, businessId, caller: script.caller, language: script.language, startedAt } });

  for (const step of script.steps) {
    if ("wait" in step) { t += step.wait; continue; }
    if ("hold" in step) {
      const b = script.booking;
      if (b) later(t, () => emit({ type: "spot.held", hold: { callId, planId: b.planId, spotId: b.spotId, start: b.start, end: b.end } }));
      continue;
    }
    if ("book" in step) {
      const b = script.booking;
      if (b) later(t, () => {
        const booking: Booking = { ...b, id: `b-live-${seq}-${Date.now() % 100000}`, callId };
        bookingId = booking.id;
        db.bookings.push(booking);
        emit({ type: "booking.created", callId, booking, message: script.toast ?? "Booking created" });
      });
      t += 500;
      continue;
    }
    const id = `${callId}-${line++}`;
    const parts = step.text.split(" ");
    const { say: role, text } = step;
    parts.forEach((_, i) => {
      t += WORD_MS;
      const done = i === parts.length - 1;
      later(t, () => emit({ type: "transcript.delta", callId, line: { id, role, text: parts.slice(0, i + 1).join(" "), partial: !done } }));
    });
    later(t, () => transcript.push({ role, text }));
    t += GAP_MS;
  }

  later(t + 600, () => {
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    const minute = nowMinutes() + Math.min(seq, 15);
    const record = {
      id: callId, businessId, startedAt: isoAt(0, minute), caller: script.caller, language: script.language,
      outcome: script.outcome, durationSec: seconds, summary: script.summary, rescued: true,
      transcript: transcript.map((l, i) => ({ id: `${callId}-t${i}`, role: l.role, text: l.text, at: Math.round((i / transcript.length) * seconds) })),
    };
    void bookingId;
    db.calls.unshift(record);
    emit({ type: "call.ended", callId, record });
    onDone();
  });
}

/** Sample stream: a booking call and a second caller, on a loop, so the screens always have something live. */
export function createMockSource(): LiveSource {
  const sessions = new Map<string, { emit: (e: LiveEvent) => void; timers: Set<ReturnType<typeof setTimeout>>; round: number; side: number; active: number }>();

  const bookingScript = (businessId: string, round: number) =>
    businessId === "casa-verde" ? tableScript(businessId, round) : businessId === "desert-rose" ? roomScript(businessId, round) : null;

  function startRound(businessId: string, delay: number) {
    const s = sessions.get(businessId);
    if (!s) return;
    const sides = sideCalls[businessId] ?? [];
    if (!sides.length) return; // a business with no phone connected has no calls
    const schedule = (ms: number, script: Script | null | undefined) => {
      if (!script) return;
      s.active++;
      const id = setTimeout(() => {
        s.timers.delete(id);
        play(businessId, script, s.emit, s.timers, () => {
          s.active--;
          if (s.active === 0) startRound(businessId, 16000);
        });
      }, ms);
      s.timers.add(id);
    };
    schedule(delay, bookingScript(businessId, s.round++));
    schedule(delay + 9000, sides[s.side++ % sides.length]);
  }

  return {
    subscribe({ id: businessId }, onEvent) {
      const session = { emit: onEvent, timers: new Set<ReturnType<typeof setTimeout>>(), round: 0, side: 0, active: 0 };
      sessions.set(businessId, session);
      startRound(businessId, 2600);
      return () => {
        session.timers.forEach(clearTimeout);
        if (sessions.get(businessId) === session) sessions.delete(businessId);
      };
    },
    playSample(businessId) {
      const s = sessions.get(businessId);
      if (!s) return;
      const sides = sideCalls[businessId] ?? [];
      const script = bookingScript(businessId, s.round++) ?? sides[s.side++ % Math.max(1, sides.length)];
      if (!script) return;
      s.active++;
      play(businessId, script, s.emit, s.timers, () => {
        s.active--;
        if (s.active === 0) startRound(businessId, 16000);
      });
    },
  };
}
