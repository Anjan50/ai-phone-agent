import type { Business } from "../types";

// All sample businesses are fictional.
export const businesses: Business[] = [
  { id: "casa-verde", demo: true, name: "Casa Verde", type: "restaurant", city: "Tucson, AZ", timezone: "America/Phoenix", phone: "+1 (520) 555-0199" },
  { id: "desert-rose", demo: true, name: "Desert Rose Motel", type: "motel", city: "Tucson, AZ", timezone: "America/Phoenix", phone: "+1 (520) 555-0188" },
  { id: "blue-door", demo: true, name: "Blue Door Café", type: "restaurant", city: "Bisbee, AZ", timezone: "America/Phoenix", phone: "+1 (520) 555-0177", isNew: true },
];
