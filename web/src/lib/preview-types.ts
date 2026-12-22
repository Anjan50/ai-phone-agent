import type { Language } from "./types";

// Shapes for the features that exist only as screens so far. See src/lib/features.ts.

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

export type OrderStage = "new" | "preparing" | "ready" | "collected";
export interface Order {
  id: string;
  name: string;
  phone: string;
  items: { qty: number; name: string; note?: string; price: number }[];
  /** Minutes after midnight. */
  pickup: number;
  stage: OrderStage;
  payment: "link-sent" | "paid" | "at-pickup";
}

export interface Offer { id: string; title: string; when: string; says: string; price: number; on: boolean }
export interface Gap { id: string; question: string; asked: number; language: Language }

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
