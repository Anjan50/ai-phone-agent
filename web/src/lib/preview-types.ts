import type { Language, Offer } from "./types";

export interface Guest {
  id: string;
  name: string;
  phone: string;
  language: Language;
  visits: number;
  lastSeen: string;
  notes: string;
  /** Regulars ring straight through to staff instead of the assistant. */
  staffFirst: boolean;
}

export interface TextMessage { id: string; from: "guest" | "assistant" | "staff"; text: string; at: string }
export interface Thread { id: string; guest: string; phone: string; needsReply: boolean; messages: TextMessage[] }

export type OrderStage = "new" | "preparing" | "ready" | "collected" | "cancelled";
export interface Order {
  id: string;
  /** What staff and the caller call it. */
  number: string;
  name: string;
  phone: string;
  items: { qty: number; name: string; note?: string; price: number }[];
  /** Minutes after midnight. */
  pickup: number;
  stage: OrderStage;
  /** Days from today: -1 for one left over from yesterday. */
  day: number;
  test?: boolean;
}

export interface Gap { id: string; question: string; asked: number; language: Language }

export interface Insights {
  calls: number;
  saved: number;
  seconds: number;
  /** Guests or nights booked by phone. */
  units: number;
  busy: PreviewData["busy"];
  gaps: Gap[];
}

/** Sample data behind the demo's extra screens. */
export interface PreviewData {
  businessId: string;
  guests: Guest[];
  threads: Thread[];
  orders: Order[];
  offers: Offer[];
  gaps: Gap[];
  /** Calls by weekday (Mon to Sun) and by hour, from `firstHour`. */
  busy: { firstHour: number; rows: number[][] };
}
