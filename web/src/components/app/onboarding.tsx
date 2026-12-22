import { Check } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";
import type { BusinessType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Step { title: string; body: string; href: string; done: boolean; action?: string }

export const demoSteps: Step[] = [
  { title: "Add your business", body: "Name and type are saved.", href: "/settings", done: true },
  { title: "Set your hours and menu", body: "So the assistant gives callers the right answers.", href: "/settings", done: false, action: "Set hours and menu" },
  { title: "Forward your phone", body: "Keep your number. Unanswered calls go to the assistant.", href: "/settings", done: false },
  { title: "Take your first call", body: "Ring your own number and listen to it answer.", href: "/live", done: false },
];

/** For a real account, until the first real call. */
export const firstSteps = (type: BusinessType, hasSpots: boolean, tested: boolean): Step[] => [
  { title: "Set up your business", body: "Your details, hours and topics are in. Check them in Settings.", href: "/settings", done: true },
  type === "motel"
    ? { title: "Add your rooms", body: "So each booking gets a room and none is sold twice.", href: "/settings#spots", done: hasSpots, action: "Add rooms" }
    : { title: "Add your tables", body: "So each booking gets a table and none is given twice.", href: "/settings#spots", done: hasSpots, action: "Add tables" },
  { title: "Test your assistant", body: "Ask what your callers ask, and fix any answer you don't like.", href: "/test-call", done: tested, action: "Start a test call" },
  { title: "Take your first call", body: "Once your phone line is connected, real calls show up here.", href: "/live", done: false, action: "Open live calls" },
];

/** First-run checklist. The steps are a real order, so they are numbered. */
export function OnboardingChecklist({ steps }: { steps: Step[] }) {
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6" aria-labelledby="onboarding-h">
      <h2 id="onboarding-h" className="text-lg font-semibold">Four steps to your first answered call</h2>
      <p className="mt-1 text-sm text-muted-foreground">{plural(steps.filter((s) => s.done).length, "step")} done.</p>
      <ol className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title} className={cn("flex flex-col rounded-xl border p-4", i === next && "border-primary/50 bg-brand-soft/50")}>
            <span className={cn("flex size-7 items-center justify-center rounded-full text-sm font-semibold", s.done ? "bg-ok text-white" : i === next ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
              {s.done ? <Check className="size-4" aria-label="Done" /> : i + 1}
            </span>
            <p className="mt-3 text-sm font-semibold">{s.title}</p>
            <p className="mt-1 flex-1 text-sm text-muted-foreground">{s.body}</p>
            {i === next && (
              <Button asChild size="sm" className="mt-3 self-start"><Link href={s.href}>{s.action}</Link></Button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
