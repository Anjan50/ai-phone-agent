import { HeroDemo } from "@/components/landing/hero-demo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <main className="flex items-center justify-center px-6 py-12">{children}</main>
      <aside className="relative hidden flex-col justify-center overflow-hidden bg-primary px-16 text-primary-foreground lg:flex" aria-label="What you get">
        <p className="max-w-md font-display text-3xl leading-snug text-balance">While you were with a guest, your phone took a booking.</p>
        <div className="mt-12 mb-10 max-w-lg text-foreground">
          <HeroDemo />
        </div>
      </aside>
    </div>
  );
}
