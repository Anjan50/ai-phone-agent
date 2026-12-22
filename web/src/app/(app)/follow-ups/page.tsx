import type { Metadata } from "next";
import Screen from "./screen";

export const metadata: Metadata = { title: "Follow-ups" };
export const instant = false;

export default function Page() {
  return <Screen />;
}
