import type { Booking } from "../types";

const t = (h: number, m = 0) => h * 60 + m;
let n = 0;
const table = (planId: string, spotId: string, start: number, guest: string, size: number,
               extra: Partial<Booking> = {}): Booking => ({
  id: `b${++n}`, businessId: "casa-verde", planId, spotId, guest, size, start, end: start + (size > 4 ? 105 : 90),
  phone: `+1 (520) 555-01${String(10 + n).padStart(2, "0")}`, status: "confirmed", source: "call", ...extra,
});
const room = (spotId: string, start: number, nights: number, guest: string, size: number,
              extra: Partial<Booking> = {}): Booking => ({
  id: `b${++n}`, businessId: "desert-rose", planId: "dr-rooms", spotId, guest, size, start, end: start + nights,
  phone: `+1 (520) 555-01${String(10 + (n % 80)).padStart(2, "0")}`, status: "confirmed", source: "call", ...extra,
});

// Table 12 at 8:00 PM and room 107 tonight are left free on purpose: the sample live call books them.
export const bookings: Booking[] = [
  table("cv-dining", "T9", t(12), "Hannah Ortiz", 3, { source: "staff" }),
  table("cv-dining", "T2", t(12, 30), "Devon Clarke", 2),
  table("cv-dining", "T6", t(13), "Aiko Tanaka", 4),
  table("cv-dining", "T1", t(17, 30), "Priya Nair", 2, { callId: "cv-c3" }),
  table("cv-dining", "T12", t(17, 30), "Okafor family", 6, { request: "Birthday candle with dessert" }),
  table("cv-dining", "T2", t(18), "Sam Whitaker", 2),
  table("cv-dining", "T5", t(18), "Elena Ruiz", 4, { request: "Habla español", callId: "cv-c7" }),
  table("cv-dining", "T6", t(18, 30), "Marcus Bell", 4),
  table("cv-dining", "T13", t(18, 45), "Grace Lindqvist", 4, { request: "Booth, quiet corner" }),
  table("cv-dining", "T3", t(19), "Tomás Herrera", 2, { status: "pending" }),
  table("cv-dining", "T8", t(19), "Noor Rahman", 4, { callId: "cv-c1" }),
  table("cv-dining", "T10", t(19, 15), "Ben Kowalski", 4, { request: "One vegan guest", callId: "cv-c10" }),
  table("cv-dining", "T7", t(19, 30), "Chloe Martin", 3, { status: "pending", source: "staff" }),
  table("cv-dining", "T4", t(20), "Ivy Chen", 2),
  table("cv-dining", "T5", t(20), "Rafael Gómez", 4),
  table("cv-dining", "T14", t(20), "Dana Whitfield", 4, { request: "Wheelchair access" }),
  table("cv-dining", "T11", t(20, 15), "Leo Fontaine", 4),
  table("cv-patio", "P4", t(18, 30), "Mei Sato", 4, { status: "pending" }),
  table("cv-patio", "P1", t(19), "Arjun Mehta", 2),
  table("cv-patio", "P3", t(20), "Sofia Castillo", 2, { callId: "cv-c12" }),
  room("R101", 0, 2, "Walter Pruitt", 2),
  room("R102", 0, 1, "Lucía Fernández", 2, { request: "Late check-in, about 11 PM", callId: "dr-c3" }),
  room("R103", 1, 3, "Owen Gallagher", 4),
  room("R104", 0, 3, "Amara Diallo", 2, { callId: "dr-c1" }),
  room("R105", 2, 3, "Kenji Watanabe", 2),
  room("R106", 0, 1, "Ruth Abernathy", 4, { status: "pending" }),
  room("R107", 4, 2, "Paolo Ricci", 2),
  room("R108", 0, 2, "Jasmine Boyd", 2, { request: "Ground floor, near parking" }),
  room("R109", 0, 4, "Hector Salinas", 2, { source: "staff" }),
  room("R110", 3, 3, "Nadia Petrov", 4),
  room("R111", 0, 1, "Curtis Lane", 2),
  room("R112", 1, 2, "Fatima Zahra", 2, { status: "pending" }),
  room("R113", 0, 2, "Gus Halvorsen", 4, { request: "Travelling with a small dog", callId: "dr-c6" }),
  room("R115", 5, 3, "Imani Brooks", 2),
  room("R116", 0, 1, "Diego Morales", 2),
];
