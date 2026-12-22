import type { Metadata } from "next";
import { GetStarted } from "@/components/app/auth-form";

export const metadata: Metadata = { title: "Get started" };

export default function Page() {
  return <GetStarted />;
}
