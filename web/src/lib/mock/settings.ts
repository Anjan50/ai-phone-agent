import type { Settings } from "../types";

const week = (open: string, close: string, closedDays: string[] = []) =>
  ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => ({
    day, open, close, closed: closedDays.includes(day),
  }));

export const voices = [
  { id: "marisol", name: "Marisol", note: "Warm and unhurried. Speaks English and Spanish." },
  { id: "dana", name: "Dana", note: "Bright and friendly. Speaks English and Spanish." },
  { id: "theo", name: "Theo", note: "Calm and clear. English only." },
];

export const timezones = ["America/Phoenix", "America/Los_Angeles", "America/Denver", "America/Chicago", "America/New_York"];

const tables = (n: number) => Array.from({ length: n }, (_, i) => ({ name: String(i + 1), seats: i < 4 ? 2 : 4, kind: "" }));
const rooms = Array.from({ length: 16 }, (_, i) => ({ name: String(101 + i), seats: i % 3 === 2 ? 4 : 2, kind: ["Queen", "King", "Two queens"][i % 3] }));
const menu = [{ name: "Carne asada plate", price: 18 }, { name: "Street tacos", price: 4 }, { name: "Vegan burrito", price: 13 }];

export const settings: Settings[] = [
  {
    businessId: "casa-verde",
    profile: { name: "Casa Verde", type: "restaurant", address: "418 N 4th Ave, Tucson, AZ 85705", timezone: "America/Phoenix", phone: "+1 (520) 555-0199" },
    hours: week("11:00", "22:00", ["Monday"]),
    knowledge: [
      { id: "k1", title: "Menu highlights", detail: "Tacos on corn tortillas, carne asada plate, grilled fish, four vegan dishes. Kids' menu with four dishes." },
      { id: "k2", title: "Allergies", detail: "Corn tortillas and grilled dishes are gluten-free. Chips use a separate fryer. Ask guests to tell their server." },
      { id: "k3", title: "Parking", detail: "Free lot behind the building, entrance on 4th Street." },
      { id: "k4", title: "Large groups", detail: "Parties of 9 or more and all catering go to the manager. Transfer the call." },
      { id: "k5", title: "Dogs", detail: "Welcome on the patio only. Service animals anywhere." },
    ],
    voices,
    voice: { voiceId: "marisol", defaultLanguage: "en", spanish: true },
    handling: { mode: "staff-first", ringDelay: 15, transferNumber: "+1 (520) 555-0100", notifyNumber: "", maxMinutes: 8 },
    disclosure: { recordCalls: true, recordingNotice: true, aiDisclosure: true, keepDays: 0 },
    spots: tables(14), offers: [], menu,
  },
  {
    businessId: "desert-rose",
    profile: { name: "Desert Rose Motel", type: "motel", address: "2210 E Benson Hwy, Tucson, AZ 85714", timezone: "America/Phoenix", phone: "+1 (520) 555-0188" },
    hours: week("07:00", "23:00"),
    knowledge: [
      { id: "k1", title: "Room types", detail: "Queen (2 guests), King (2 guests), Two queens (up to 4 guests). All ground floor with parking at the door." },
      { id: "k2", title: "Check-in and check-out", detail: "Check-in from 3 PM, check-out by 11 AM. Front desk staffed 7 AM to 11 PM." },
      { id: "k3", title: "Pets", detail: "Small dogs welcome, $20 per stay." },
      { id: "k4", title: "Breakfast and pool", detail: "Coffee and pastries in the lobby 6 to 9:30 AM. Heated pool open until 10 PM." },
      { id: "k5", title: "Refunds and weekly rates", detail: "Staff only. Transfer the call or take a message." },
    ],
    voices,
    voice: { voiceId: "dana", defaultLanguage: "en", spanish: true },
    handling: { mode: "always-ai", ringDelay: 0, transferNumber: "+1 (520) 555-0101", notifyNumber: "", maxMinutes: 10 },
    disclosure: { recordCalls: true, recordingNotice: true, aiDisclosure: true, keepDays: 0 },
    spots: rooms, offers: [], menu: [],
  },
  {
    businessId: "blue-door",
    profile: { name: "Blue Door Café", type: "restaurant", address: "", timezone: "America/Phoenix", phone: "+1 (520) 555-0177" },
    hours: week("07:00", "15:00"),
    knowledge: [],
    voices,
    voice: { voiceId: "marisol", defaultLanguage: "en", spanish: true },
    handling: { mode: "staff-first", ringDelay: 15, transferNumber: "", notifyNumber: "", maxMinutes: 8 },
    disclosure: { recordCalls: true, recordingNotice: true, aiDisclosure: true, keepDays: 0 },
    spots: tables(5), offers: [], menu: [],
  },
];
