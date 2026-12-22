import type { Business } from "../types";

// All sample businesses are fictional.
export const businesses: Business[] = [
  { id: "casa-verde", slug: "example-restaurant", name: "Casa Verde", type: "restaurant", city: "Tucson, AZ", timezone: "America/Phoenix", phone: "+1 (520) 555-0199" },
  { id: "desert-rose", slug: "example-motel", name: "Desert Rose Motel", type: "motel", city: "Tucson, AZ", timezone: "America/Phoenix", phone: "+1 (520) 555-0188" },
  { id: "blue-door", name: "Blue Door Café", type: "restaurant", city: "Bisbee, AZ", timezone: "America/Phoenix", phone: "+1 (520) 555-0177", isNew: true },
];
