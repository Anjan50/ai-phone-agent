import type { Metadata } from "next";
import Screen from "./screen";

export const metadata: Metadata = { title: "Reservations" };
// The owner app loads its data in the browser after sign-in, so it is not prerendered.
export const instant = false;

export default function Page() {
  return <Screen />;
}
