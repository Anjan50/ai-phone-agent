import type { FollowUp } from "../backend";

// Demo only. All people and requests here are fictional.
const item = (id: string, kind: FollowUp["kind"], title: string, detail: string, who: string, n: number, when: string, callId: string, facts: FollowUp["facts"] = []): FollowUp => ({
  id, kind, title, detail, who, phone: `+152055501${n}`, phoneText: `(520) 555-01${n}`, when, callId, facts, done: false, test: false,
});

// Each one matches the sample call it opens (calls.ts).
export const followUps: Record<string, FollowUp[]> = {
  "casa-verde": [
    item("cv-f1", "group", "Office party catering", "Wants the options and pricing. Was transferred to the manager.", "", 44, "Today, 6:31 PM", "cv-c4", [["Guests", "About 30"], ["When", "January"], ["Occasion", "Office party"]]),
    item("cv-f2", "message", "Left a grey wool jacket at lunch", "At a round table by the window, around noon. Would like a call this evening.", "", 27, "Today, 5:58 PM", "cv-c5"),
    item("cv-f3", "message", "Thursday's delivery time changed", "It will come between 7 and 9 AM instead of the afternoon.", "Produce supplier", 58, "Yesterday, 4:15 PM", "cv-c14"),
  ],
  "desert-rose": [
    item("dr-f1", "urgent", "Still waiting for a refund", "Cancelled a stay last week. Was transferred to the front desk.", "", 91, "Today, 3:20 PM", "dr-c4"),
    item("dr-f2", "group", "Work crew, weekly rate", "Wants a call back today with a quote.", "", 53, "Today, 10:48 AM", "dr-c5", [["Guests", "4"], ["When", "January, three weeks"], ["Occasion", "Work crew"]]),
  ],
};
