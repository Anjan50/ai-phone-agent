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
const loman = "https://loman.ai/";
const hostie = "https://hostie.ai/";
const carly = "https://www.usecarly.com/blog/ai-for-hotels/";

export const features = [
  {
    id: "insights", href: "/insights", title: "Insights", order: "First",
    what: "What your phone brought in, when it rings most, and the questions the assistant couldn't answer.",
    why: "Owners need to see that the assistant pays for itself. The unanswered questions show exactly what to add next.",
    seenAt: [
      { name: "Loman", url: loman, note: "shows monthly revenue, staff hours reclaimed and extra calls captured" },
      { name: "Slang AI", url: slang, note: "reviews every call for quality and reports across locations" },
    ],
    ours: "Every estimate shows its sum, and the owner sets the average spend. Unanswered questions can be fixed on the spot.",
    have: "Calls, bookings and call lengths are already stored.",
    needs: ["Record each question the assistant could not answer", "Add up calls by hour and weekday", "Save the average spend per guest"],
  },
  {
    id: "test-call", href: "/test-call", title: "Test your assistant", order: "First",
    what: "Ask a question the way a caller would, and see what the assistant says and where the answer came from.",
    why: "Owners won't forward a real phone line until they trust the answers.",
    seenAt: [
      { name: "Loman", url: loman, note: "lets visitors talk to a demo in about 30 seconds" },
      { name: "Carly", url: carly, note: "lets you test with a call from your own phone" },
    ],
    ours: "Shows which of your topics the answer came from, so a wrong answer can be traced and fixed.",
    have: "The backend has a practice mode that runs a conversation without a phone line.",
    needs: ["Connect this screen to practice mode", "Ring the owner's phone, once Twilio is connected"],
  },
  {
    id: "guests", href: "/guests", title: "Guests", order: "Next",
    what: "The assistant knows returning callers by their number, and can put your regulars straight through to staff.",
    why: "Independent places live on regulars, and a regular should not have to explain who they are.",
    seenAt: [
      { name: "Slang AI", url: slang, note: "recognises VIPs and sends them to staff" },
      { name: "Hostie", url: hostie, note: "keeps guest history with the restaurant" },
    ],
    ours: "One switch per guest, and notes in the owner's own words.",
    have: "The backend already stores each caller's number, name, notes and last call.",
    needs: ["Read the guest's notes at the start of a call", "Skip the assistant for staff-first guests", "Let a guest ask to be forgotten"],
  },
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
    id: "orders", href: "/orders", title: "Phone orders", order: "Later",
    what: "The assistant takes pickup orders by phone and they land on a board for the kitchen.",
    why: "For many restaurants the phone rings for takeout more than for tables.",
    seenAt: [
      { name: "Loman", url: loman, note: "takes full orders, collects payment and sends tickets to the POS" },
    ],
    ours: "Card numbers are never spoken. The guest gets a payment link by text or pays at pickup.",
    needs: ["A menu with prices and options", "An order tool for the assistant that reads the order back", "Payment links", "A link to the restaurant's POS"],
  },
  {
    id: "offers", href: "/offers", title: "Offers", order: "Later",
    what: "Small extras the assistant may suggest, like dessert or a late check-out, and what to offer when you're full.",
    why: "It adds a little to each booking, and turns \"sorry, we're full\" into another time.",
    seenAt: [
      { name: "Loman", url: loman, note: "suggests featured items during the call" },
      { name: "Slang AI", url: slang, note: "offers a sister location when the first choice is full" },
      { name: "Carly's hotel comparison", url: carly, note: "lists early check-in and upgrades as common hotel upsells" },
    ],
    ours: "The owner sees the exact words, and the assistant suggests at most one thing per call.",
    needs: ["Pass active offers to the assistant", "Count how often each one is accepted"],
  },
  {
    id: "take-over", href: "/live", title: "Take over a call", order: "Next",
    what: "Join a live call from the transcript and speak to the caller yourself.",
    why: "You can already read along. Sometimes you see that you should step in.",
    seenAt: [{ name: "Hostie", url: hostie, note: "lets staff jump in at any time" }],
    ours: "The caller is told a person is joining, so nobody is confused about who is speaking.",
    have: "The backend can already transfer a call to the staff number.",
    needs: ["Start that transfer from the dashboard"],
  },
] as const satisfies readonly Feature[];

export type FeatureId = (typeof features)[number]["id"];
export const featureById = (id: FeatureId): Feature => features.find((f) => f.id === id)!;
