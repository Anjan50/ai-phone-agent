import { wallClock } from "./clock";
import { dayOffsetOf, minutesOf } from "./format";
import type { LiveCall, LiveLine } from "./live/types";
import type { Gap, Guest, Insights, Order, OrderStage } from "./preview-types";
import type { Booking, Business, Call, Language, Outcome, Settings } from "./types";

/**
 * Calls to the real Python backend (app/routes/api.py), through the rewrite in next.config.ts.
 * api.ts has the same functions on sample data, for the demo.
 */
export class SignInNeeded extends Error {}
/** The backend said no, and why, in words for the owner. */
export class Refused extends Error {}
/** What to put under "not saved". */
export const reason = (e: unknown) => (e instanceof Refused ? e.message : "Check your connection and try again.");

async function request<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api${path}`, body === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (r.status === 401) throw new SignInNeeded("Sign in first");
  if (!r.ok) {
    const answer = (await r.json().catch(() => null)) as { error?: unknown } | null;
    throw typeof answer?.error === "string" ? new Refused(answer.error) : new Error(`The backend answered ${r.status}`);
  }
  return r.json() as Promise<T>;
}

export interface Me { email: string; name: string; businesses: Business[] }

export const fetchMe = () => request<Me>("/me");

/** Posts a sign-in form. `error` is what to tell the person, or "" when it worked. */
async function submit(path: string, body: unknown): Promise<{ error: string; email?: string }> {
  try {
    const r = await fetch(`/api${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const answer = (await r.json()) as { error?: string; email?: string };
    if (typeof answer.error === "string") return { error: answer.error, email: answer.email };
  } catch { /* fall through: same message as a server that answers with an error */ }
  return { error: "We couldn't reach the server. Check your connection and try again." };
}

export const signIn = (email: string, password: string) => submit("/login", { email, password });
export const signOut = () => submit("/logout", {});
/** Whose one-time link this is. */
export const checkLink = (token: string) => submit("/link", { token });
export const choosePassword = (token: string, password: string) => submit("/password", { token, password });

export interface FollowUp {
  id: string;
  kind: "urgent" | "group" | "message";
  title: string;
  detail: string;
  who: string;
  /** Ready to dial, or "" when the caller's number couldn't be read. */
  phone: string;
  phoneText: string;
  when: string;
  callId: string;
  facts: [label: string, value: string][];
  done: boolean;
  /** Left through the simulator, not by a real caller. */
  test: boolean;
}

interface FollowUpJson {
  id: string; kind: FollowUp["kind"]; subject: string; detail: string; who: string; phone: string; phoneAsGiven: string;
  at: string; callId: string; facts: { size?: number; when?: string; occasion?: string }; done: boolean; test: boolean;
}

interface CallJson {
  id: string; startedAt: string; caller: string; language: Language; outcome: Outcome; durationSec: number; summary: string;
  hasRecording: boolean; test: boolean; wiped: boolean; rescued: boolean; transcript: LineJson[];
}
interface LineJson { role: "ai" | "caller" | "note"; text: string; at: number }

/** "+15205550142" -> "(520) 555-0142" */
const phoneText = (n: string) => n.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3");

/** "Today, 7:21 PM" at the business. */
function when(iso: string, timeZone: string): string {
  const day = (d: Date) => d.toLocaleDateString("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" });
  const at = new Date(iso);
  const now = new Date();
  const word = day(at) === day(now) ? "Today" : day(at) === day(new Date(now.getTime() - 86_400_000)) ? "Yesterday" : day(at);
  return `${word}, ${at.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" })}`;
}

export async function fetchFollowUps(business: Business): Promise<FollowUp[]> {
  const rows = await request<FollowUpJson[]>(`/follow-ups?business=${encodeURIComponent(business.id)}`);
  return rows.map(({ subject, phoneAsGiven, at, facts, ...f }) => ({
    ...f,
    title: subject || (f.detail.length <= 80 ? f.detail : `Message from ${f.who || "a caller"}`),
    phoneText: f.phone ? phoneText(f.phone) : phoneAsGiven,
    when: when(at, business.timezone),
    facts: ([["Guests", facts.size?.toString()], ["When", facts.when], ["Occasion", facts.occasion]] as const)
      .flatMap(([label, value]) => (value ? [[label, value] as [string, string]] : [])),
  }));
}

export const setFollowUpDone = (id: string, done: boolean) => request<{ id: string; done: boolean }>(`/follow-ups/${id}`, { done });

const callerText = (number: string, test: boolean) => phoneText(number) || (test ? "Test call" : "Hidden number");

const toCall = ({ hasRecording, ...c }: CallJson, { id, timezone }: Business): Call => ({
  ...c,
  businessId: id,
  startedAt: wallClock(new Date(c.startedAt), timezone),
  caller: callerText(c.caller, c.test),
  recordingUrl: hasRecording ? `/api/calls/${c.id}/recording` : null,
  transcript: c.transcript.map((l, i) => ({ ...l, id: `${c.id}-${i}` })),
});

const of = (business: Business) => `?business=${encodeURIComponent(business.id)}`;

export const fetchCall = async (id: string, business: Business) => toCall(await request<CallJson>(`/calls/${id}`), business);
export const fetchCalls = async (business: Business) => (await request<CallJson[]>(`/calls${of(business)}`)).map((c) => toCall(c, business));
export const deleteCall = (id: string) => request(`/calls/${id}/delete`, {});

// ---- Bookings ----

interface BookingJson {
  id: string; callId: string | null; guest: string; phone: string; size: number; guests: number | null; date: string; time: string;
  minutes: number; roomType: string; request: string; spot: string; test?: boolean;
}

function toBooking(b: BookingJson, business: Business): Booking {
  const day = dayOffsetOf(b.date);
  const start = b.time ? minutesOf(`${b.date}T${b.time}`) : 0;
  const motel = business.type === "motel";
  return {
    id: b.id, businessId: business.id, planId: "all", spotId: b.spot, spotLabel: b.spot, guest: b.guest, phone: phoneText(b.phone),
    size: motel ? b.guests ?? 1 : b.size, start: motel ? day : start, end: motel ? day + b.size : start + b.minutes, day: motel ? undefined : day,
    request: [motel && b.roomType, b.request].filter(Boolean).join(", ") || undefined,
    status: "confirmed", callId: b.callId ?? undefined, source: b.callId ? "call" : "staff", test: b.test,
  };
}

export const fetchBookings = async (business: Business) => (await request<BookingJson[]>(`/bookings${of(business)}`)).map((b) => toBooking(b, business));

export interface NewBooking { guest: string; phone: string; date: string; time: string; size: number; guests: number | null; request: string; spot: string }
export const addBooking = (business: Business, b: NewBooking) => request(`/bookings${of(business)}`, b);
export const cancelBooking = (id: string) => request(`/bookings/${id}`, { cancel: true });
export const moveBooking = (id: string, spot: string) => request(`/bookings/${id}`, { spot });

// ---- Calls in progress ----

interface LiveJson {
  id: string; caller: string; language: Language; startedAt: string; test: boolean; transcript: LineJson[];
  held: BookingJson | null; booked: BookingJson[];
}

export async function fetchLive(business: Business): Promise<{ call: LiveCall; lines: LiveLine[]; bookings: Booking[] }[]> {
  const rows = await request<LiveJson[]>(`/live${of(business)}`);
  return rows.map((c) => {
    const bookings = c.booked.map((b) => toBooking(b, business));
    const held = c.held && toBooking(c.held, business);
    return {
      bookings,
      lines: c.transcript.map((l, i) => ({ id: `${c.id}-${i}`, role: l.role, text: l.text, partial: false })),
      call: {
        id: c.id, businessId: business.id, caller: callerText(c.caller, c.test), language: c.language, startedAt: Date.parse(c.startedAt),
        test: c.test, booked: bookings.at(-1),
        hold: held ? { callId: c.id, planId: "all", spotId: held.spotId, spotLabel: held.spotLabel, start: held.start, end: held.end, day: held.day } : undefined,
      },
    };
  });
}

export const sendAssist = (callId: string, text: string) => request(`/calls/${callId}/assist`, { text });
export const takeOver = (callId: string) => request(`/calls/${callId}/take-over`, {});

// ---- Typed test calls ----

export interface TestCall { over: boolean; failed: boolean; practice: boolean; booked: boolean; lines: LineJson[] }
export const startTest = async (business: Business) => (await request<{ id: string }>(`/test-calls${of(business)}`, {})).id;
export const fetchTest = (id: string) => request<TestCall>(`/test-calls/${id}`);
export const sayInTest = (id: string, text: string) => request(`/test-calls/${id}/say`, { text });
export const endTest = (id: string) => request(`/test-calls/${id}/end`, {});

// ---- Settings ----

/** Only the parts that changed, so two open tabs can't undo each other's work. */
export type SettingsPatch = Partial<Omit<Settings, "businessId" | "voices">>;

const readable = (s: Settings): Settings => ({
  ...s,
  profile: { ...s.profile, phone: phoneText(s.profile.phone) },
  handling: { ...s.handling, transferNumber: phoneText(s.handling.transferNumber), notifyNumber: phoneText(s.handling.notifyNumber) },
});
export const fetchSettings = async (business: Business) => readable(await request<Settings>(`/settings${of(business)}`));
export const saveSettings = async (business: Business, patch: SettingsPatch) => readable(await request<Settings>(`/settings${of(business)}`, patch));

// ---- Guests, insights, orders ----

export type GuestPatch = Partial<Pick<Guest, "name" | "notes" | "staffFirst">>;
export const fetchGuests = async (business: Business) =>
  (await request<Guest[]>(`/guests${of(business)}`)).map((g) => ({ ...g, phone: phoneText(g.phone), lastSeen: wallClock(new Date(g.lastSeen), business.timezone) }));
export const changeGuest = (id: string, patch: GuestPatch) => request(`/guests/${id}`, patch);
export const forgetGuest = (id: string) => request(`/guests/${id}/forget`, {});

export const fetchInsights = (business: Business) => request<Insights>(`/insights${of(business)}`);
export const closeGap = (business: Business, gap: Gap) => request(`/gaps/${gap.id}/close${of(business)}`, {});

type OrderJson = Omit<Order, "number" | "pickup" | "day"> & { number: number; date: string; time: string };
export const fetchOrders = async (business: Business): Promise<Order[]> =>
  (await request<OrderJson[]>(`/orders${of(business)}`)).map(({ date, time, ...o }) => ({
    ...o, number: String(o.number), phone: phoneText(o.phone), pickup: minutesOf(`${date}T${time}`), day: dayOffsetOf(date),
  }));
export const moveOrder = (business: Business, id: string, stage: OrderStage) => request(`/orders/${id}${of(business)}`, { stage });
