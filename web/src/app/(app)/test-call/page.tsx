import type { Metadata } from "next";
import Screen from "./screen";

export const metadata: Metadata = { title: "Test your assistant" };
export const instant = false;

export default function Page() {
  return <Screen />;
}
