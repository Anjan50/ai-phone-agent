/**
 * Features that are designed but not built. Each has a screen on sample data.
 * This list is the single source for the "Preview" banners and the /roadmap page.
 * When a feature goes live, remove its entry here and its <PreviewNotice>.
 */
export interface Feature {
  id: string;
  href: string;
  title: string;
  /** What the owner gets, shown on the feature's own screen. */
  what: string;
  why: string;
  /** Where the idea came from, with links. Shown on /roadmap only. */
  seenAt: { name: string; url: string; note: string }[];
  /** How ours differs. */
  ours: string;
  /** What the backend needs before this can be switched on. */
  needs: string[];
  /** What the backend already stores that helps. */
  have?: string;
  order: "First" | "Next" | "Later";
}

const slang = "https://www.slang.ai/";
const hostie = "https://hostie.ai/";

export const features = [
  {
    id: "messages", href: "/messages", title: "Text messages", order: "Next",
    what: "Booking confirmations and guests' replies in one place. The assistant answers simple texts and leaves the rest to you.",
    why: "Guests reply to confirmations. Today nobody would see those replies.",
    seenAt: [
      { name: "Hostie", url: hostie, note: "puts calls, texts and emails in one place" },
      { name: "Slang AI", url: slang, note: "texts confirmations and links" },
    ],
    ours: "Only replies to guests who called or booked. No marketing texts.",
    have: "The backend already sends a confirmation text after a booking.",
    needs: ["Receive texts through Twilio", "Register the number for business texting (US rule)", "Honour STOP replies"],
  },
  {
    id: "ring-me", href: "/test-call", title: "Ring my phone", order: "Next",
    what: "The assistant rings you, so you can hear its voice the way a caller does.",
    why: "Typing shows what it says. A call shows how it sounds and how fast it answers.",
    seenAt: [],
    ours: "It would use your own topics, hours and tables.",
    have: "Typed test calls already run the whole conversation.",
    needs: ["A phone line, once Twilio is connected"],
  },
  {
    id: "payment-links", href: "/orders", title: "Payment links for orders", order: "Later",
    what: "Guests pay for a pickup order from a link in a text message.",
    why: "Some places want the money before they start cooking.",
    seenAt: [],
    ours: "Card numbers are never spoken on the phone.",
    have: "Phone orders work today, paid at pickup.",
    needs: ["A payments account", "Texting through Twilio", "A link to the restaurant's till"],
  },
] as const satisfies readonly Feature[];

export type FeatureId = (typeof features)[number]["id"];
export const featureById = (id: FeatureId): Feature => features.find((f) => f.id === id)!;
