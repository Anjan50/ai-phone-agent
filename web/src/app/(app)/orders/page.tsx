import type { Metadata } from "next";
import Screen from "./screen";

export const metadata: Metadata = { title: "Phone orders" };
export const instant = false;

export default function Page() {
  return <Screen />;
}
