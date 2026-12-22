import { Check, LayoutDashboard, PhoneForwarded, PhoneIncoming, Sparkles } from "lucide-react";
import Link from "next/link";
import { BrandLockup } from "@/components/app/brand-mark";
import { DemoButton } from "@/components/app/demo-button";
import { FloorVisual, LanguagesVisual, LiveCallsVisual, RecordingVisual, TranscriptVisual } from "@/components/landing/feature-visuals";
import { HeroDemo } from "@/components/landing/hero-demo";
import { Drift, Reveal } from "@/components/landing/reveal";
import { SiteNav } from "@/components/landing/site-nav";
import { Button } from "@/components/ui/button";
import { brand } from "@/lib/brand";

const steps = [
  { icon: PhoneIncoming, title: "A call comes in", body: "Your phone rings like always. If your staff are busy or you're closed, the call passes to your AI host." },
  { icon: Sparkles, title: "The AI answers and books", body: "It greets the caller, answers their question from your own menu and hours, and takes the booking." },
  { icon: LayoutDashboard, title: "You see it on your dashboard", body: "The table turns green on your floor map. The recording and a one-line summary are waiting for you." },
];

const features = [
  { title: "See calls as they happen", body: "Every call in progress, who's calling, and how long they've been on.", visual: <LiveCallsVisual />, wide: true },
  { title: "Read along, word by word", body: "Open any live call and watch the conversation appear as it's spoken.", visual: <TranscriptVisual /> },
  { title: "A floor map anyone can read", body: "Green is booked, grey is free. Drag the time to see tonight at 8.", visual: <FloorVisual /> },
  { title: "English and Spanish", body: "The assistant answers in the language your caller speaks.", visual: <LanguagesVisual /> },
  { title: "Recordings and summaries", body: "Replay any call, or read the one-line summary and move on.", visual: <RecordingVisual />, wide: true },
];

// Placeholder prices. Replace with your real plans before this page goes public.
const plans = [
  { name: "Starter", price: "$49", per: "a month", for: "One location, lighter call volume", items: ["200 answered calls a month", "English and Spanish", "Call log with summaries"] },
  { name: "Busy", price: "$129", per: "a month", for: "A full dining room or a full motel", items: ["800 answered calls a month", "Live transcript and floor map", "Text confirmations to guests"], featured: true },
  { name: "Group", price: "Let's talk", per: "", for: "Several locations", items: ["Every location in one account", "Shared reporting", "Help setting up each phone line"] },
];

// Invented quotes, labelled as samples on the page. Replace with real customers' words.
const quotes = [
  { quote: "Friday nights we used to let the phone ring. Now those calls turn into tables.", who: "Restaurant owner", where: "Sample quote" },
  { quote: "Half our late-night callers speak Spanish. It just answers them.", who: "Motel manager", where: "Sample quote" },
  { quote: "I check the map from behind the counter and know what tonight looks like.", who: "Café owner", where: "Sample quote" },
];

const faqs = [
  { q: "Do I need a new phone number?", a: "No. You keep the number your customers already know. You turn on call forwarding with your phone company so unanswered calls go to the assistant. It takes a few minutes." },
  { q: "Will callers know they're talking to an AI?", a: "Yes. The assistant says so in its greeting. That setting is on from the start, and we recommend keeping it on." },
  { q: "What if the assistant doesn't know the answer?", a: "It doesn't guess. It only uses what you've written about your business. Anything else, it offers to transfer the caller to your staff or takes a message." },
  { q: "Can my staff still answer the phone?", a: "Yes. Choose \"staff first\" and your phone rings as usual. The assistant only picks up when nobody else can." },
  { q: "Does it call my customers?", a: "No. It only answers calls that come in to you. It never makes marketing calls." },
];

export default function LandingPage() {
  return (
    <div className="bg-background">
      <SiteNav />
      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-x-12 gap-y-16 px-5 pt-10 pb-28 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <h1 className="font-display text-[clamp(2.6rem,6vw,4.4rem)] leading-[1.04] tracking-tight text-balance">
              {brand.line}
            </h1>
            <p className="mt-5 max-w-xl text-xl leading-relaxed text-foreground/80 text-pretty">
              Your AI host answers, books, and speaks your customers&apos; language.
            </p>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
              For restaurants and motels. When your staff can&apos;t pick up, {brand.name} does, and every booking shows up on your floor map.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 px-6 text-base"><Link href="/signup">Get started</Link></Button>
              <DemoButton size="lg" variant="outline" className="h-12 bg-card px-6 text-base">See a demo</DemoButton>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">Works with the phone number you already have.</p>
          </div>
          <Drift className="px-3 sm:px-10 lg:px-6">
            <HeroDemo />
          </Drift>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-16 bg-primary text-primary-foreground">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <h2 className="font-display text-3xl sm:text-4xl">How it works</h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <Reveal delay={i * 0.12} className="h-full rounded-2xl bg-primary-foreground/8 p-6 ring-1 ring-primary-foreground/15">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 items-center justify-center rounded-full bg-primary-foreground font-semibold text-primary">{i + 1}</span>
                      <s.icon className="size-5 opacity-80" aria-hidden />
                    </div>
                    <h3 className="mt-5 text-xl font-semibold">{s.title}</h3>
                    <p className="mt-2 leading-relaxed text-primary-foreground/85">{s.body}</p>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-24">
          <h2 className="max-w-2xl font-display text-3xl text-balance sm:text-4xl">Everything your phone did today, on one screen</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-6">
            {features.map((f) => (
              <Reveal key={f.title} className={f.wide ? "md:col-span-6 lg:col-span-4" : "md:col-span-3 lg:col-span-2"}>
                <article className="flex h-full flex-col rounded-2xl border bg-card p-6 shadow-soft">
                  <div className="min-h-28 rounded-xl bg-background p-4">{f.visual}</div>
                  <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
                  <p className="mt-1 text-muted-foreground">{f.body}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Works with your current phone */}
        <section className="border-y bg-card">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 md:grid-cols-2">
            <div>
              <PhoneForwarded className="size-8 text-primary" aria-hidden />
              <h2 className="mt-4 font-display text-3xl text-balance sm:text-4xl">Works with your current phone</h2>
              <p className="mt-4 max-w-lg text-lg leading-relaxed text-muted-foreground">
                No new number, no new handsets, nothing to install. You switch on call forwarding and the calls you&apos;d have missed are answered.
              </p>
            </div>
            <ul className="space-y-3 text-base">
              {["Keep the number printed on your menus and signs", "Your staff answer first, if you want them to", "Callers can always ask for a person", "Turn it off any time by switching forwarding off"].map((t) => (
                <li key={t} className="flex items-start gap-3 rounded-xl border bg-background px-4 py-3">
                  <Check className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden /> {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-3xl sm:text-4xl">Simple pricing</h2>
            <p className="rounded-full bg-pending-soft px-3 py-1 text-sm font-medium text-pending-ink">Sample prices, not final</p>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {plans.map((p) => (
              <Reveal key={p.name}>
                <article className={`flex h-full flex-col rounded-2xl border p-6 ${p.featured ? "border-primary bg-brand-soft/60 shadow-lift" : "bg-card shadow-soft"}`}>
                  <h3 className="text-lg font-semibold">{p.name}</h3>
                  <p className="text-sm text-muted-foreground">{p.for}</p>
                  <p className="mt-5 text-4xl font-semibold tracking-tight">{p.price} <span className="text-base font-normal text-muted-foreground">{p.per}</span></p>
                  <ul className="mt-5 flex-1 space-y-2 text-sm">
                    {p.items.map((it) => <li key={it} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden /> {it}</li>)}
                  </ul>
                  <Button asChild className="mt-6 h-10" variant={p.featured ? "default" : "outline"}><Link href="/signup">{p.price.startsWith("$") ? "Get started" : "Talk to us"}</Link></Button>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Testimonials */}
        <section className="bg-card">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <h2 className="font-display text-3xl sm:text-4xl">What owners could say</h2>
            <p className="mt-2 text-muted-foreground">These are sample quotes for layout. They are not from real businesses.</p>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {quotes.map((q) => (
                <figure key={q.quote} className="rounded-2xl border bg-background p-6">
                  <blockquote className="font-display text-xl leading-snug">&ldquo;{q.quote}&rdquo;</blockquote>
                  <figcaption className="mt-4 flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium">{q.who}</span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{q.where}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-16 px-5 py-24">
          <h2 className="font-display text-3xl sm:text-4xl">Questions owners ask</h2>
          <div className="mt-8 divide-y rounded-2xl border bg-card">
            {faqs.map((f) => (
              <details key={f.q} className="group px-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded py-4 text-base font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span className="text-xl text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="pb-5 leading-relaxed text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Closing */}
        <section className="bg-primary text-primary-foreground">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-16">
            <h2 className="max-w-xl font-display text-3xl text-balance sm:text-4xl">The next call you can&apos;t get to is already on its way.</h2>
            <Button asChild size="lg" variant="secondary" className="h-12 px-6 text-base"><Link href="/signup">Get started</Link></Button>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-10 text-sm text-muted-foreground">
        <BrandLockup className="text-foreground" />
        <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
          <a href="#how" className="hover:text-foreground">How it works</a>
          <a href="#pricing" className="hover:text-foreground">Pricing</a>
          <Link href="/login" className="hover:text-foreground">Sign in</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
          <Link href="/components" className="hover:text-foreground">Component gallery</Link>
        </nav>
        <p>The assistant always tells callers it is an AI.</p>
      </footer>
    </div>
  );
}
