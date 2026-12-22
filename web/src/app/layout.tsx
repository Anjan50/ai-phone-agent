import type { Metadata } from "next";
import { Geist, Young_Serif } from "next/font/google";
import { brand } from "@/lib/brand";
import { Providers } from "./providers";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const young = Young_Serif({ variable: "--font-young", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: { default: `${brand.name}: an AI host for your restaurant or motel phone`, template: `%s | ${brand.name}` },
  description: "An AI host answers the calls your staff can't, takes bookings in English and Spanish, and shows you every call and reservation.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} ${young.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
