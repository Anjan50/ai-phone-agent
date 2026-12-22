import type { Metadata } from "next";
import { SetPasswordForm } from "@/components/app/auth-form";

export const metadata: Metadata = { title: "Choose your password", robots: { index: false }, referrer: "no-referrer" };

export default function Page() {
  return <SetPasswordForm />;
}
