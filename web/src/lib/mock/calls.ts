import { isoAt } from "../format";
import type { Call, Language, Outcome, TranscriptLine } from "../types";

type Turn = [role: "caller" | "ai", text: string];

/** Give each line a plausible moment in the call, from how long it takes to say. */
export function timed(turns: Turn[], idPrefix: string): { lines: TranscriptLine[]; seconds: number } {
  let at = 0;
  const lines = turns.map(([role, text], i) => {
    const line = { id: `${idPrefix}-${i}`, role, text, at: Math.round(at) };
    at += text.split(" ").length / 2.7 + 1.1;
    return line;
  });
  return { lines, seconds: Math.round(at + 1) };
}

const hello = {
  "casa-verde": {
    en: "Thanks for calling Casa Verde. I'm the restaurant's AI assistant, and this call may be recorded. How can I help?",
    es: "Gracias por llamar a Casa Verde. Soy el asistente de IA del restaurante y esta llamada puede ser grabada. ¿En qué le puedo ayudar?",
  },
  "desert-rose": {
    en: "Thanks for calling Desert Rose Motel. I'm the motel's AI assistant, and this call may be recorded. How can I help?",
    es: "Gracias por llamar a Desert Rose Motel. Soy el asistente de IA del motel y esta llamada puede ser grabada. ¿En qué le puedo ayudar?",
  },
} as const;
type Biz = keyof typeof hello;

interface Spec {
  id: string;
  day: number;
  at: number;
  caller: string;
  lang?: Language;
  outcome: Outcome;
  summary: string;
  turns: Turn[];
  rescued?: boolean;
}

const build = (biz: Biz, s: Spec): Call => {
  const lang = s.lang ?? "en";
  const { lines, seconds } = timed([["ai", hello[biz][lang]], ...s.turns], s.id);
  return {
    id: s.id, businessId: biz, startedAt: isoAt(s.day, s.at), caller: s.caller, language: lang,
    outcome: s.outcome, durationSec: seconds, summary: s.summary, transcript: lines, rescued: s.rescued,
  };
};

const t = (h: number, m = 0) => h * 60 + m;
const num = (n: number) => `+1 (520) 555-01${String(n).padStart(2, "0")}`;

const casaVerde: Spec[] = [
  { id: "cv-c2", day: 0, at: t(18, 55), caller: num(31), lang: "es", outcome: "info", rescued: true,
    summary: "Asked in Spanish about Christmas Eve hours and parking. Told them 4 to 9 PM and the free lot behind the building.",
    turns: [
      ["caller", "Hola, ¿van a abrir en Nochebuena?"],
      ["ai", "Sí. En Nochebuena abrimos de 4 a 9 de la noche. El día de Navidad estamos cerrados."],
      ["caller", "Perfecto. ¿Y hay estacionamiento?"],
      ["ai", "Sí, hay un estacionamiento gratuito detrás del edificio, con entrada por la calle Cuarta."],
      ["caller", "Muchas gracias."],
      ["ai", "Con gusto. ¡Que tenga buena noche!"],
    ] },
  { id: "cv-c4", day: 0, at: t(18, 31), caller: num(44), outcome: "transferred", rescued: true,
    summary: "Wants catering for an office party of about 30 in January. Transferred to the manager.",
    turns: [
      ["caller", "Hi, do you do catering? We have an office party of about thirty people in January."],
      ["ai", "We do cater, and a party that size is something our manager plans directly. I'll transfer you now so you get exact options and pricing."],
      ["caller", "Great, thanks."],
      ["ai", "One moment while I connect you."],
    ] },
  { id: "cv-c5", day: 0, at: t(17, 58), caller: num(27), outcome: "saved", rescued: true,
    summary: "Left a grey wool jacket at table 9 during lunch. Wants a call back on this number.",
    turns: [
      ["caller", "Hi, I think I left my jacket there at lunch today. It's a grey wool one."],
      ["ai", "I'm sorry about that. I can't check the lost and found myself, but I'll pass this to the staff right away. Where were you sitting?"],
      ["caller", "By the window, a round table. Around noon."],
      ["ai", "Got it: a grey wool jacket, window table, around noon. Is this the best number to call you back on?"],
      ["caller", "Yes, this one."],
      ["ai", "Thank you. Someone from the team will call you back this evening."],
    ] },
  { id: "cv-c6", day: 0, at: t(17, 10), caller: num(52), outcome: "info",
    summary: "Asked about gluten-free options. Told them about the corn tortillas, grilled fish and the separate fryer.",
    turns: [
      ["caller", "Do you have gluten-free options? My daughter has celiac."],
      ["ai", "Yes. All our tacos come on corn tortillas, and the grilled fish and the carne asada plate are gluten-free. We use a separate fryer for the chips."],
      ["caller", "That's really helpful. Thank you."],
      ["ai", "You're welcome. Tell your server when you arrive and the kitchen will take extra care."],
    ] },
  { id: "cv-c7", day: 0, at: t(16, 42), caller: num(16), lang: "es", outcome: "booked", rescued: true,
    summary: "Booked Table 5 for 6:00 PM, party of 4, under Elena Ruiz. Prefers service in Spanish.",
    turns: [
      ["caller", "Buenas tardes, quisiera una mesa para cuatro hoy a las seis."],
      ["ai", "Claro. Déjeme revisar hoy a las 6:00 PM para cuatro personas."],
      ["ai", "Sí tenemos disponibilidad. ¿A nombre de quién hago la reserva?"],
      ["caller", "Elena Ruiz."],
      ["ai", "Gracias, Elena. Queda reservada la Mesa 5 hoy a las 6:00 PM para cuatro personas. Le envío la confirmación por mensaje de texto."],
      ["caller", "Muchas gracias."],
    ] },
  { id: "cv-c1", day: 0, at: t(15, 48), caller: num(42), outcome: "booked", rescued: true,
    summary: "Booked Table 8 for 7:00 PM, party of 4, under Noor Rahman.",
    turns: [
      ["caller", "Hi, can I get a table for four tonight at seven?"],
      ["ai", "Let me check tonight at 7:00 PM for four."],
      ["ai", "Yes, 7:00 PM works. Can I get a name for the booking?"],
      ["caller", "Noor Rahman."],
      ["ai", "Thanks, Noor. You're booked: Table 8 tonight at 7:00 PM, party of four. I'll text a confirmation to this number."],
      ["caller", "Wonderful, thanks."],
    ] },
  { id: "cv-c3", day: 0, at: t(14, 20), caller: num(13), outcome: "booked",
    summary: "Booked Table 1 for 5:30 PM, party of 2, under Priya Nair.",
    turns: [
      ["caller", "Hello, I'd like to book a table for two for five thirty today."],
      ["ai", "Let me check today at 5:30 PM for two."],
      ["ai", "That's available. What name should I put it under?"],
      ["caller", "Priya Nair."],
      ["ai", "You're booked, Priya: Table 1 today at 5:30 PM, party of two. A confirmation text is on its way."],
      ["caller", "Thank you!"],
    ] },
  { id: "cv-c8", day: 0, at: t(13, 5), caller: num(68), outcome: "dropped",
    summary: "Caller hung up during the greeting.",
    turns: [] },
  { id: "cv-c9", day: 0, at: t(12, 15), caller: num(35), outcome: "info", rescued: true,
    summary: "Asked what time the kitchen closes tonight. Told them 9:30 PM, with the bar open until 11.",
    turns: [
      ["caller", "What time does your kitchen close tonight?"],
      ["ai", "The kitchen takes last orders at 9:30 PM tonight, and the bar stays open until 11."],
      ["caller", "Okay, thanks."],
      ["ai", "You're welcome. Hope to see you later!"],
    ] },
  { id: "cv-c10", day: 0, at: t(11, 32), caller: num(19), outcome: "booked", rescued: true,
    summary: "Booked Table 10 for 7:15 PM, party of 4, under Ben Kowalski. One vegan guest.",
    turns: [
      ["caller", "Hi, table for four tonight, quarter past seven if you have it. One of us is vegan."],
      ["ai", "Let me check tonight at 7:15 PM for four."],
      ["ai", "I have that. We have several vegan dishes, and I'll note it for the kitchen. What name is it under?"],
      ["caller", "Ben Kowalski."],
      ["ai", "You're booked, Ben: Table 10 tonight at 7:15 PM, party of four, with one vegan guest noted."],
      ["caller", "Perfect."],
    ] },
  { id: "cv-c12", day: -1, at: t(19, 26), caller: num(71), lang: "es", outcome: "booked", rescued: true,
    summary: "Booked patio table 3 for tomorrow at 8:00 PM, party of 2, under Sofia Castillo.",
    turns: [
      ["caller", "Hola, ¿tienen mesa en el patio mañana a las ocho, para dos?"],
      ["ai", "Déjeme revisar mañana a las 8:00 PM en el patio para dos personas."],
      ["ai", "Sí, hay una mesa disponible. ¿A nombre de quién?"],
      ["caller", "Sofia Castillo."],
      ["ai", "Listo, Sofia. Mesa 3 del patio, mañana a las 8:00 PM, para dos personas."],
    ] },
  { id: "cv-c13", day: -1, at: t(18, 2), caller: num(24), outcome: "info", rescued: true,
    summary: "Asked if dogs are allowed. Told them yes, on the patio only.",
    turns: [
      ["caller", "Quick question, can I bring my dog?"],
      ["ai", "Dogs are welcome on the patio, and we'll bring a water bowl. Inside, only service animals are allowed."],
      ["caller", "Great, patio it is."],
    ] },
  { id: "cv-c14", day: -1, at: t(16, 15), caller: num(58), outcome: "saved", rescued: true,
    summary: "A produce supplier asked for the owner about Thursday's delivery window. Message taken.",
    turns: [
      ["caller", "Hi, this is the produce delivery. I need to speak with the owner about Thursday."],
      ["ai", "The owner isn't available right now. I can take a message and make sure it reaches them today."],
      ["caller", "Tell them Thursday's delivery will come between seven and nine in the morning instead of the afternoon."],
      ["ai", "Thursday's delivery, between 7 and 9 AM instead of the afternoon. I'll pass that on now."],
    ] },
  { id: "cv-c15", day: -1, at: t(12, 40), caller: num(39), outcome: "transferred",
    summary: "Disputed a charge from Saturday. Transferred to staff.",
    turns: [
      ["caller", "I was charged twice on Saturday and I need this fixed."],
      ["ai", "I'm sorry about that. I can't see payment records, so I'm transferring you to a member of staff who can look into it now."],
    ] },
  { id: "cv-c16", day: -2, at: t(19, 5), caller: num(46), outcome: "booked", rescued: true,
    summary: "Booked a table for 6 on Saturday at 7:30 PM under Laura Bennett. Birthday.",
    turns: [
      ["caller", "I'd like a table for six this Saturday at seven thirty. It's a birthday."],
      ["ai", "Let me check Saturday at 7:30 PM for six."],
      ["ai", "I can do that. Happy birthday to them! What name is the booking under?"],
      ["caller", "Laura Bennett."],
      ["ai", "You're booked, Laura: Saturday at 7:30 PM, party of six. I've noted the birthday."],
    ] },
  { id: "cv-c17", day: -3, at: t(17, 44), caller: num(62), lang: "es", outcome: "info",
    summary: "Asked in Spanish whether there is a kids' menu. Told them yes, with four dishes.",
    turns: [
      ["caller", "¿Tienen menú para niños?"],
      ["ai", "Sí, tenemos un menú infantil con cuatro platillos, entre ellos quesadillas y tacos de pollo."],
      ["caller", "Gracias."],
    ] },
  { id: "cv-c18", day: -5, at: t(20, 12), caller: num(33), outcome: "dropped",
    summary: "Caller hung up before saying anything.", turns: [] },
];

const desertRose: Spec[] = [
  { id: "dr-c2", day: 0, at: t(19, 2), caller: num(84), outcome: "info", rescued: true,
    summary: "Asked about check-in time and whether the pool is heated. Told them 3 PM and yes.",
    turns: [
      ["caller", "What time is check-in? And is the pool heated?"],
      ["ai", "Check-in starts at 3 PM and the front desk is staffed until 11 PM. The pool is heated and open until 10."],
      ["caller", "Thanks a lot."],
    ] },
  { id: "dr-c3", day: 0, at: t(17, 36), caller: num(77), lang: "es", outcome: "booked", rescued: true,
    summary: "Booked Room 102 for tonight, 1 night, under Lucía Fernández. Arriving around 11 PM.",
    turns: [
      ["caller", "Hola, necesito una habitación para esta noche. Llego tarde, como a las once."],
      ["ai", "Déjeme revisar esta noche, una noche."],
      ["ai", "Tengo una habitación con cama queen. ¿A nombre de quién la reservo?"],
      ["caller", "Lucía Fernández."],
      ["ai", "Listo, Lucía. Habitación 102, esta noche. Anoté que llega cerca de las 11 PM y la recepción la estará esperando."],
    ] },
  { id: "dr-c4", day: 0, at: t(15, 20), caller: num(91), outcome: "transferred", rescued: true,
    summary: "Needs a refund for a cancelled stay last week. Transferred to the front desk.",
    turns: [
      ["caller", "I cancelled my stay last week and haven't got my refund."],
      ["ai", "I'm sorry for the wait. I can't see payments, so I'm transferring you to the front desk, who can check it now."],
    ] },
  { id: "dr-c1", day: 0, at: t(13, 12), caller: num(65), outcome: "booked", rescued: true,
    summary: "Booked Room 104 for tonight, 3 nights, under Amara Diallo.",
    turns: [
      ["caller", "Do you have a king room for three nights starting tonight?"],
      ["ai", "Let me check tonight for three nights."],
      ["ai", "Yes, I have a king room. What name is the booking under?"],
      ["caller", "Amara Diallo."],
      ["ai", "You're booked, Amara: Room 104, a king, tonight for three nights. Check-in is from 3 PM."],
    ] },
  { id: "dr-c5", day: 0, at: t(10, 48), caller: num(53), outcome: "saved",
    summary: "Asked about a weekly rate for a work crew of four in January. Wants a call back.",
    turns: [
      ["caller", "I have a crew of four coming for three weeks in January. Do you do weekly rates?"],
      ["ai", "We do offer weekly rates, and the manager sets those for longer stays. Can I have them call you back today with a quote?"],
      ["caller", "Yes please, on this number."],
      ["ai", "Thank you. I've passed on: four guests, three weeks in January, weekly rate."],
    ] },
  { id: "dr-c6", day: -1, at: t(18, 50), caller: num(29), outcome: "booked", rescued: true,
    summary: "Booked Room 113 for 2 nights under Gus Halvorsen. Travelling with a small dog.",
    turns: [
      ["caller", "Are you pet friendly? I've got a small dog and need two nights from tomorrow."],
      ["ai", "Yes, small dogs are welcome for a $20 fee per stay. Let me check tomorrow for two nights."],
      ["ai", "I have a room with two queens. What name should I use?"],
      ["caller", "Gus Halvorsen."],
      ["ai", "You're booked, Gus: Room 113, tomorrow for two nights, with a small dog noted."],
    ] },
  { id: "dr-c7", day: -1, at: t(14, 5), caller: num(37), lang: "es", outcome: "info",
    summary: "Asked in Spanish how far the motel is from the airport. Told them about 15 minutes by car.",
    turns: [
      ["caller", "¿Qué tan lejos están del aeropuerto?"],
      ["ai", "Estamos a unos 15 minutos en coche del aeropuerto de Tucson."],
      ["caller", "Gracias."],
    ] },
  { id: "dr-c8", day: -2, at: t(21, 30), caller: num(48), outcome: "dropped",
    summary: "Caller hung up during the greeting.", turns: [] },
  { id: "dr-c9", day: -4, at: t(9, 15), caller: num(59), outcome: "info", rescued: true,
    summary: "Asked if breakfast is included. Told them coffee and pastries from 6 to 9:30 AM.",
    turns: [
      ["caller", "Is breakfast included?"],
      ["ai", "Coffee and pastries are free in the lobby from 6 to 9:30 every morning."],
    ] },
];

export const calls: Call[] = [
  ...casaVerde.map((s) => build("casa-verde", s)),
  ...desertRose.map((s) => build("desert-rose", s)),
].sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));

export { hello as greetings };
