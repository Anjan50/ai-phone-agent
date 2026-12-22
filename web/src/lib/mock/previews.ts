import { isoAt } from "../format";
import type { PreviewData } from "../preview-types";

const t = (h: number, m = 0) => h * 60 + m;
const num = (n: number) => `+1 (520) 555-01${String(n).padStart(2, "0")}`;

// All people, prices and messages here are fictional.
export const previews: PreviewData[] = [
  {
    businessId: "casa-verde",
    guests: [
      { id: "g1", name: "Elena Ruiz", phone: num(16), language: "es", visits: 14, lastSeen: isoAt(-9, t(18)), notes: "Prefers service in Spanish. Likes the booth by the window.", staffFirst: true },
      { id: "g2", name: "Noor Rahman", phone: num(42), language: "en", visits: 6, lastSeen: isoAt(-20, t(19)), notes: "Usually a party of 4.", staffFirst: false },
      { id: "g3", name: "Ben Kowalski", phone: num(19), language: "en", visits: 3, lastSeen: isoAt(-31, t(19, 15)), notes: "One vegan guest.", staffFirst: false },
      { id: "g4", name: "Laura Bennett", phone: num(46), language: "en", visits: 9, lastSeen: isoAt(-12, t(19, 30)), notes: "Birthday on Saturday, party of 6.", staffFirst: true },
      { id: "g5", name: "Sofia Castillo", phone: num(71), language: "es", visits: 2, lastSeen: isoAt(-44, t(20)), notes: "Asks for the patio.", staffFirst: false },
      { id: "g6", name: "Priya Nair", phone: num(13), language: "en", visits: 1, lastSeen: isoAt(-60, t(17, 30)), notes: "", staffFirst: false },
    ],
    threads: [
      { id: "t1", guest: "Ben Kowalski", phone: num(19), needsReply: true, messages: [
        { id: "m1", from: "assistant", text: "Casa Verde: Table 10 is booked for tonight at 7:15 PM, party of 4. Reply C to cancel.", at: isoAt(0, t(11, 34)) },
        { id: "m2", from: "guest", text: "Thanks! Could we bring our own cake?", at: isoAt(0, t(18, 12)) },
      ] },
      { id: "t2", guest: "Noor Rahman", phone: num(42), needsReply: false, messages: [
        { id: "m1", from: "assistant", text: "Casa Verde: Table 8 is booked for tonight at 7:00 PM, party of 4. Reply C to cancel.", at: isoAt(0, t(15, 50)) },
        { id: "m2", from: "guest", text: "Where do we park?", at: isoAt(0, t(18, 20)) },
        { id: "m3", from: "assistant", text: "There's a free lot behind the building. The entrance is on 4th Street.", at: isoAt(0, t(18, 20)) },
      ] },
      { id: "t3", guest: "Elena Ruiz", phone: num(16), needsReply: false, messages: [
        { id: "m1", from: "assistant", text: "Casa Verde: Mesa 5 reservada para hoy a las 6:00 PM, 4 personas. Responda C para cancelar.", at: isoAt(0, t(16, 44)) },
        { id: "m2", from: "guest", text: "Gracias, ahí nos vemos.", at: isoAt(0, t(16, 47)) },
      ] },
    ],
    orders: [
      { id: "118", number: "118", name: "Marcus", phone: num(61), pickup: t(20, 5), day: 0, stage: "new", items: [{ qty: 2, name: "Carne asada plate", price: 18 }, { qty: 1, name: "Kids' quesadilla", note: "No onion", price: 8 }] },
      { id: "117", number: "117", name: "Aiko", phone: num(63), pickup: t(20), day: 0, stage: "new", items: [{ qty: 6, name: "Street tacos", note: "Corn tortillas", price: 4 }, { qty: 2, name: "Agua fresca", price: 4 }] },
      { id: "116", number: "116", name: "Devon", phone: num(64), pickup: t(19, 50), day: 0, stage: "preparing", items: [{ qty: 1, name: "Grilled fish plate", note: "Gluten-free", price: 21 }] },
      { id: "115", number: "115", name: "Hannah", phone: num(66), pickup: t(19, 40), day: 0, stage: "ready", items: [{ qty: 3, name: "Vegan burrito", price: 13 }] },
    ],
    offers: [
      { id: "o1", title: "Add a dessert", when: "On phone orders over $25", says: "Would you like to add our churros for the table?", price: 9, on: true },
      { id: "o2", title: "Another time tonight", when: "When the time they want is full", says: "Eight o'clock is full, but I can offer 7:15 or 9:00.", price: 0, on: true },
      { id: "o3", title: "Our other location", when: "When the whole night is full", says: "We're full tonight, but our café in Bisbee has room tomorrow. Shall I check for you?", price: 0, on: false },
      { id: "o4", title: "Birthday candle and flan", when: "When a caller mentions a birthday", says: "Happy birthday! Would you like us to bring out a flan with a candle?", price: 7, on: true },
    ],
    gaps: [
      { id: "q1", question: "Can we bring our own cake?", asked: 4, language: "en" },
      { id: "q2", question: "Do you have high chairs?", asked: 3, language: "en" },
      { id: "q3", question: "¿Aceptan tarjetas de regalo?", asked: 2, language: "es" },
    ],
    busy: { firstHour: 11, rows: [
      [0, 1, 0, 0, 1, 1, 2, 1, 0, 0, 0], [2, 3, 1, 1, 2, 3, 5, 5, 3, 2, 1], [2, 3, 2, 1, 1, 3, 5, 6, 4, 2, 1], [3, 3, 2, 1, 2, 4, 6, 6, 4, 2, 1],
      [3, 5, 3, 2, 3, 6, 9, 10, 8, 5, 2], [4, 6, 5, 3, 4, 7, 11, 12, 9, 5, 3], [5, 7, 5, 3, 2, 4, 6, 5, 3, 1, 0],
    ] },
  },
  {
    businessId: "desert-rose",
    guests: [
      { id: "g1", name: "Hector Salinas", phone: num(35), language: "es", visits: 11, lastSeen: isoAt(0, t(15)), notes: "Stays every other week for work. Room 109.", staffFirst: true },
      { id: "g2", name: "Gus Halvorsen", phone: num(29), language: "en", visits: 4, lastSeen: isoAt(-1, t(16)), notes: "Travels with a small dog.", staffFirst: false },
      { id: "g3", name: "Lucía Fernández", phone: num(77), language: "es", visits: 1, lastSeen: isoAt(0, t(17, 36)), notes: "Late check-in, about 11 PM.", staffFirst: false },
      { id: "g4", name: "Amara Diallo", phone: num(65), language: "en", visits: 2, lastSeen: isoAt(0, t(13, 12)), notes: "", staffFirst: false },
    ],
    threads: [
      { id: "t1", guest: "Lucía Fernández", phone: num(77), needsReply: false, messages: [
        { id: "m1", from: "assistant", text: "Desert Rose Motel: Habitación 102 reservada para esta noche. La recepción cierra a las 11 PM.", at: isoAt(0, t(17, 38)) },
        { id: "m2", from: "guest", text: "¿Y si llego a las 11:15?", at: isoAt(0, t(18, 5)) },
        { id: "m3", from: "staff", text: "No hay problema, la esperamos.", at: isoAt(0, t(18, 9)) },
      ] },
      { id: "t2", guest: "Gus Halvorsen", phone: num(29), needsReply: true, messages: [
        { id: "m1", from: "assistant", text: "Desert Rose Motel: Room 113 is booked for 2 nights. Small dogs are $20 per stay.", at: isoAt(-1, t(18, 52)) },
        { id: "m2", from: "guest", text: "Could we stay one more night?", at: isoAt(0, t(18, 40)) },
      ] },
    ],
    orders: [],
    offers: [
      { id: "o1", title: "Early check-in", when: "When they arrive before 3 PM and a room is ready", says: "Your room could be ready at one o'clock for $15. Would you like that?", price: 15, on: true },
      { id: "o2", title: "Late check-out", when: "On stays of two nights or more", says: "Would you like to keep the room until 1 PM on your last day for $15?", price: 15, on: true },
      { id: "o3", title: "Bigger room", when: "When three or more guests ask for one bed", says: "For three of you, a room with two queens is $12 more a night. Shall I book that?", price: 12, on: false },
    ],
    gaps: [
      { id: "q1", question: "Do you have a laundry room?", asked: 5, language: "en" },
      { id: "q2", question: "¿Hay lugar para un tráiler?", asked: 3, language: "es" },
      { id: "q3", question: "Is there a fridge in the room?", asked: 2, language: "en" },
    ],
    busy: { firstHour: 11, rows: [
      [1, 1, 1, 2, 2, 3, 3, 4, 3, 3, 2], [1, 1, 2, 1, 2, 3, 4, 3, 3, 2, 2], [1, 2, 1, 2, 2, 3, 4, 4, 3, 3, 2], [2, 2, 2, 2, 3, 4, 5, 5, 4, 3, 3],
      [2, 3, 3, 4, 5, 7, 8, 8, 7, 5, 4], [3, 3, 3, 4, 5, 6, 7, 8, 6, 5, 4], [2, 2, 2, 2, 2, 3, 3, 3, 2, 2, 1],
    ] },
  },
  { businessId: "blue-door", guests: [], threads: [], orders: [], offers: [], gaps: [], busy: { firstHour: 11, rows: [] } },
];
