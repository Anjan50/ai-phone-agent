import type { Business, Call, Language, Outcome } from "./types";

/**
 * Calls to the real Python backend (app/routes/api.py), through the rewrite in next.config.ts.
 * Features move here from api.ts, which answers from sample data, as each one is built.
 */
export class SignInNeeded extends Error {}

async function request<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api${path}`, body === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (r.status === 401) throw new SignInNeeded("Sign in first");
  if (!r.ok) throw new Error(`The backend answered ${r.status}`);
  return r.json() as Promise<T>;
}

/** Signs this browser in to the backend. Returns what went wrong, or "" when it worked. */
export async function signInToBackend(password: string): Promise<string> {
  try {
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    if (r.ok) return "";
    if (r.status === 401 || r.status === 429) return ((await r.json()) as { error: string }).error;
  } catch { /* fall through: same message as a server that answers with an error */ }
  return "The backend isn't answering. Check that it's running, then try again.";
}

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
  hasRecording: boolean; transcript: { role: "ai" | "caller"; text: string; at: number }[];
}

/** "+15205550142" -> "(520) 555-0142" */
const phoneText = (n: string) => n.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3");

/** "Today, 7:21 PM" at the business, from the real clock (the rest of the app still runs on sample time). */
function when(iso: string, timeZone: string): string {
  const day = (d: Date) => d.toLocaleDateString("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" });
  const at = new Date(iso);
  const now = new Date();
  const word = day(at) === day(now) ? "Today" : day(at) === day(new Date(now.getTime() - 86_400_000)) ? "Yesterday" : day(at);
  return `${word}, ${at.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" })}`;
}

export async function fetchFollowUps(business: Business): Promise<FollowUp[]> {
  if (!business.slug) return [];
  const rows = await request<FollowUpJson[]>(`/follow-ups?business=${encodeURIComponent(business.slug)}`);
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

export async function fetchCall(id: string, timezone: string): Promise<Call> {
  const { hasRecording, ...c } = await request<CallJson>(`/calls/${id}`);
  return {
    ...c,
    businessId: "",
    caller: phoneText(c.caller) || "Hidden number",
    when: when(c.startedAt, timezone),
    recordingUrl: hasRecording ? `/api/calls/${id}/recording` : null,
    transcript: c.transcript.map((l, i) => ({ ...l, id: `${id}-${i}` })),
  };
}
