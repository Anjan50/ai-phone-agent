import type { Metadata } from "next";
import Screen from "./screen";

export const metadata: Metadata = { title: "Planned features" };
export const instant = false;

export default function Page() {
  return <Screen />;
}
