import { Check } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const steps = [
  { title: "Add your business", body: "Name and type are saved.", href: "/settings", done: true },
  { title: "Set your hours and menu", body: "So the assistant gives callers the right answers.", href: "/settings", done: false },
  { title: "Forward your phone", body: "Keep your number. Unanswered calls go to the assistant.", href: "/settings", done: false },
  { title: "Take your first call", body: "Ring your own number and listen to it answer.", href: "/live", done: false },
];

/** First-run checklist. The steps are a real order, so they are numbered. */
export function OnboardingChecklist() {
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6" aria-labelledby="onboarding-h">
      <h2 id="onboarding-h" className="text-lg font-semibold">Four steps to your first answered call</h2>
      <p className="mt-1 text-sm text-muted-foreground">Most owners finish in about fifteen minutes. One step is already done.</p>
      <ol className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title} className={cn("flex flex-col rounded-xl border p-4", i === next && "border-primary/50 bg-brand-soft/50")}>
            <span className={cn("flex size-7 items-center justify-center rounded-full text-sm font-semibold", s.done ? "bg-ok text-white" : i === next ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
              {s.done ? <Check className="size-4" aria-label="Done" /> : i + 1}
            </span>
            <p className="mt-3 text-sm font-semibold">{s.title}</p>
            <p className="mt-1 flex-1 text-sm text-muted-foreground">{s.body}</p>
            {i === next && (
              <Button asChild size="sm" className="mt-3 self-start"><Link href={s.href}>Set hours and menu</Link></Button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
