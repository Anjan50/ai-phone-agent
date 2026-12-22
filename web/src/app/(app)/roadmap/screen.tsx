"use client";

import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { features, type Feature } from "@/lib/features";

const groups: { order: Feature["order"]; title: string; body: string }[] = [
  { order: "First", title: "Build first", body: "Small steps from what the backend already does, and the most useful to an owner every day." },
  { order: "Next", title: "Build next", body: "These need two-way texting or changes to how calls are routed." },
  { order: "Later", title: "Build later", body: "These need a priced menu, payments or links to other systems." },
];

/** Working notes for the team, not a customer page. Delete it once the features are built. */
export default function RoadmapScreen() {
  const all: readonly Feature[] = features;
  return (
    <>
      <PageHeader title="Planned features" description="Designed on sample data, not built yet. Notes for you and your team, not for customers: remove this page before launch." />
      <div className="space-y-12">
        {groups.map((g) => (
          <section key={g.order} aria-labelledby={`g-${g.order}`}>
            <h2 id={`g-${g.order}`} className="text-lg font-semibold">{g.title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{g.body}</p>
            <ul className="mt-4 space-y-4">
              {all.filter((f) => f.order === g.order).map((f) => (
                <li key={f.id} className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="max-w-2xl">
                      <h3 className="font-semibold">{f.title}</h3>
                      <p className="mt-1 text-sm">{f.what}</p>
                    </div>
                    <Button asChild size="sm" variant="outline"><Link href={f.href}>{f.id === "take-over" ? "Open live calls" : "Open the screen"}</Link></Button>
                  </div>
                  <dl className="mt-5 grid gap-x-8 gap-y-5 text-sm md:grid-cols-2">
                    <div><dt className="font-medium">Why</dt><dd className="mt-1 text-muted-foreground">{f.why}</dd></div>
                    <div><dt className="font-medium">How ours differs</dt><dd className="mt-1 text-muted-foreground">{f.ours}</dd></div>
                    <div>
                      <dt className="font-medium">Where the idea came from</dt>
                      <dd className="mt-1 text-muted-foreground">
                        <ul className="space-y-1">{f.seenAt.map((s) => <li key={s.name}><a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-primary underline-offset-4 hover:underline">{s.name}</a> {s.note}.</li>)}</ul>
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">What it needs</dt>
                      <dd className="mt-1 text-muted-foreground">
                        {f.have && <p className="mb-1.5">{f.have}</p>}
                        <ul className="list-disc space-y-1 pl-4">{f.needs.map((n) => <li key={n}>{n}</li>)}</ul>
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
