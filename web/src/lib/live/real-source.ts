import { fetchLive } from "../backend";
import type { LiveCall, LiveSource } from "./types";

const BUSY_MS = 1000;
const QUIET_MS = 4000;

/** Asks the backend what is being said, once a second during a call. Pauses while the tab is hidden. */
export const realSource: LiveSource = {
  subscribe(business, onEvent) {
    let known = new Map<string, LiveCall>();
    let first = true;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function look() {
      if (document.hidden) return; // `seen` starts it again
      try {
        const now = await fetchLive(business);
        if (stopped) return;
        for (const { call, lines, bookings } of now) {
          const before = known.get(call.id);
          if (!before) onEvent({ type: "call.started", call });
          // A booking made before this page was opened is old news.
          const fresh = bookings.length > 0 && bookings.at(-1)!.id !== before?.booked?.id && !first;
          if (fresh) onEvent({ type: "booking.created", callId: call.id, booking: bookings.at(-1)!, message: "New booking" });
          onEvent({ type: "call.updated", call, lines });
        }
        for (const id of known.keys()) if (!now.some((c) => c.call.id === id)) onEvent({ type: "call.ended", callId: id });
        known = new Map(now.map((c) => [c.call.id, c.call]));
        first = false;
      } catch {
        /* a dropped connection: keep what is on screen and ask again */
      }
      clearTimeout(timer); // coming back to the tab may have started a second round
      if (!stopped) timer = setTimeout(look, known.size ? BUSY_MS : QUIET_MS);
    }
    const seen = () => {
      clearTimeout(timer);
      void look();
    };
    document.addEventListener("visibilitychange", seen);
    void look();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", seen);
    };
  },
};
