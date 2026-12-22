import type { FloorPlan, Spot } from "../types";

const round = (id: string, x: number, y: number, seats: number): Spot =>
  ({ id, label: id.replace(/^[TP]/, ""), x, y, w: seats > 2 ? 1.3 : 0.95, d: seats > 2 ? 1.3 : 0.95, shape: "round", seats });
const rect = (id: string, x: number, y: number, seats: number, w = 1.5, d = 1): Spot =>
  ({ id, label: id.replace(/^[TP]/, ""), x, y, w, d, shape: "rect", seats });

const roomKinds = ["Queen", "King", "Two queens", "Queen", "King", "Two queens", "King", "Queen"];
const rooms = (first: number, y: number): Spot[] =>
  Array.from({ length: 8 }, (_, i) => ({
    id: `R${first + i}`, label: String(first + i), x: 5.4 + i * 2.75, y, w: 2.45, d: 3, shape: "rect" as const,
    seats: roomKinds[i] === "Two queens" ? 4 : 2, kind: roomKinds[i],
  }));

/** The shape any business layout takes. Load your own with the same fields. */
export const floorPlans: FloorPlan[] = [
  {
    id: "cv-dining", businessId: "casa-verde", name: "Dining room", kind: "restaurant", width: 16, depth: 11.4,
    spots: [
      round("T1", 2, 1.7, 2), round("T2", 4.8, 1.7, 2), round("T3", 7.6, 1.7, 2), round("T4", 10.4, 1.7, 2),
      rect("T5", 2.4, 4.5, 4), rect("T6", 5.8, 4.5, 4), rect("T7", 9.2, 4.5, 4), rect("T8", 12.3, 4.5, 4),
      round("T9", 2.4, 7.4, 4), round("T10", 5.8, 7.4, 4), round("T11", 9.2, 7.4, 4),
      rect("T12", 12.6, 7.6, 6, 2.3, 1.1),
      rect("T13", 3.2, 10, 4, 1.7, 0.9), rect("T14", 7.6, 10, 4, 1.7, 0.9),
    ],
    decor: [
      { id: "bar", label: "Bar", x: 14.9, y: 2.6, w: 1.1, d: 3.6, kind: "bar" },
      { id: "door", label: "Entrance", x: 12.6, y: 11, w: 2.2, d: 0.35, kind: "entrance" },
    ],
  },
  {
    id: "cv-patio", businessId: "casa-verde", name: "Patio", kind: "restaurant", width: 11, depth: 8,
    spots: [
      round("P1", 2, 2, 2), round("P2", 5.5, 2, 4), round("P3", 9, 2, 2),
      rect("P4", 2.4, 5.6, 4), rect("P5", 5.7, 5.6, 4), rect("P6", 9, 5.6, 4, 1.5, 1),
    ],
    decor: [
      { id: "pl1", label: "Planter", x: 5.5, y: 3.9, w: 8, d: 0.4, kind: "planter" },
      { id: "door", label: "To dining room", x: 5.5, y: 7.7, w: 2, d: 0.35, kind: "entrance" },
    ],
  },
  {
    id: "dr-rooms", businessId: "desert-rose", name: "Rooms", kind: "motel", width: 27, depth: 14,
    spots: [...rooms(101, 2.3), ...rooms(109, 11.7)],
    decor: [
      { id: "office", label: "Front desk", x: 2, y: 7, w: 2.6, d: 4, kind: "office" },
      { id: "parking", label: "Parking", x: 15, y: 7, w: 19.5, d: 4.4, kind: "parking" },
    ],
  },
  {
    id: "bd-cafe", businessId: "blue-door", name: "Café", kind: "restaurant", width: 9, depth: 7,
    spots: [round("T1", 2, 2, 2), round("T2", 4.5, 2, 2), round("T3", 7, 2, 2), rect("T4", 2.6, 5, 4), rect("T5", 6.2, 5, 4)],
    decor: [{ id: "bar", label: "Counter", x: 4.5, y: 6.6, w: 5, d: 0.6, kind: "bar" }],
  },
];
