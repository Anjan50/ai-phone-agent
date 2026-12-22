import Link from "next/link";
import { BrandLockup } from "@/components/app/brand-mark";
import { legal } from "@/lib/brand";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 text-sm">
        <Link href="/" className="rounded-lg" aria-label="Home"><BrandLockup /></Link>
        <nav className="flex gap-5 text-muted-foreground" aria-label="Legal">
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
        </nav>
      </header>
      {!legal.reviewed && (
        <p className="mt-8 rounded-xl border border-pending/40 bg-pending-soft/60 px-4 py-3 text-sm">
          This is a draft. A lawyer has not checked it yet, and it is not in force.
        </p>
      )}
      <main className="pt-10 pb-20 leading-relaxed [&_a]:font-medium [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline [&_h1]:font-display [&_h1]:text-4xl [&_h2]:mt-10 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </main>
    </div>
  );
}
