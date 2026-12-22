import type { Metadata } from "next";
import { SignInForm } from "@/components/app/auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  return <SignInForm />;
}
