"use client";

import { ChartColumn, CircleCheck, Clock, DollarSign, PhoneIncoming } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { LanguageBadge } from "@/components/app/chips";
import { PageHeader, Panel } from "@/components/app/page-header";
import { PreviewGate } from "@/components/app/preview-notice";
import { StatCard } from "@/components/app/stat-card";
import { EmptyState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useStored } from "@/hooks/use-browser";
import { useCloseGap, useInsights, useSaveSettings, useSettings } from "@/hooks/use-data";
import { formatDurationWords, plural } from "@/lib/format";
import { reason } from "@/lib/backend";
import type { Gap, Insights } from "@/lib/preview-types";
import type { Business } from "@/lib/types";

const dollars = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export default function InsightsScreen() {
  const { business } = useBusiness();
  const query = useInsights(business);
  const data = query.data;
  const motel = business.type === "motel";
  const [stored, setStored] = useStored<string>(`hostline.spend.${business.id}`, motel ? "72" : "28");
  const spend = Number(stored);

  return (
    <>
      <PageHeader title="Insights" description="What your phone did for the business over the last 7 days." />
      <PreviewGate query={query} what="Your insights">
        {!data || busiest(data.busy) === 0 && data.gaps.length === 0 ? (
          <EmptyState icon={ChartColumn} title="Not enough calls yet" body="Insights appear once callers start ringing. Test calls aren't counted." />
        ) : (
          <div className="space-y-6">
            <section aria-label="Last 7 days" className="grid gap-4 md:grid-cols-3">
              <StatCard label="Estimated booking value" value={data.units * spend} format={dollars} icon={DollarSign} tone="brand" hint={`${plural(data.units, motel ? "night" : "guest")} booked by phone × $${spend}`} />
              <StatCard label="Missed calls saved" value={data.saved} icon={PhoneIncoming} hint={`Out of ${plural(data.calls, "call")}`} />
              <StatCard label="Time on the phone" value={data.seconds} format={formatDurationWords} icon={Clock} hint="Talking the assistant did for your staff" />
            </section>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label htmlFor="spend" className="font-medium">{motel ? "Average price per night" : "Average spend per guest"}</label>
              <span className="flex items-center gap-1.5">$<Input id="spend" type="number" min={0} max={999} value={spend} onChange={(e) => setStored(String(Math.min(999, Math.max(0, Number(e.target.value) || 0))))} className="w-24 bg-card" /></span>
              <span className="text-muted-foreground">Change this to match your business. It&apos;s only used for the estimate, and kept in this browser.</span>
            </div>
            <div className="grid items-start gap-6 xl:grid-cols-2">
              <Panel title="When your phone rings"><BusyTimes busy={data.busy} weeks={business.demo ? 1 : 4} /></Panel>
              <Panel title="Questions it couldn't answer"><Gaps business={business} gaps={data.gaps} /></Panel>
            </div>
          </div>
        )}
      </PreviewGate>
    </>
  );
}

const busiest = (busy: Insights["busy"]) => Math.max(0, ...busy.rows.flat());
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hour = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

/** One hue, light to dark. Every cell also carries its number for hover and screen readers. */
function BusyTimes({ busy, weeks }: { busy: Insights["busy"]; weeks: number }) {
  const cells = busy.rows.flatMap((r, d) => r.map((n, i) => ({ d, n, h: busy.firstHour + i })));
  const peak = cells.reduce((a, b) => (b.n > a.n ? b : a));
  if (!peak.n) return <p className="py-6 text-sm text-muted-foreground">No calls in the last four weeks.</p>;
  return (
    <>
      <p className="text-sm text-muted-foreground">Busiest on <span className="font-medium text-foreground">{days[peak.d]} at {hour(peak.h)}</span>, with {weeks === 1 ? `about ${plural(peak.n, "call")} an hour` : `${plural(peak.n, "call")} over the last ${weeks} weeks`}.</p>
      <table className="mt-4 w-full table-fixed border-separate border-spacing-[2px] text-xs">
        <caption className="sr-only">Calls per hour by weekday</caption>
        <thead>
          <tr><td className="w-9" />{busy.rows[0].map((_, i) => <th key={i} scope="col" className="pb-1 text-left font-normal whitespace-nowrap text-muted-foreground"><span className={i % 3 ? "sr-only" : undefined}>{hour(busy.firstHour + i)}</span></th>)}</tr>
        </thead>
        <tbody>
          {busy.rows.map((row, d) => (
            <tr key={days[d]}>
              <th scope="row" className="text-left font-normal text-muted-foreground">{days[d]}</th>
              {row.map((n, i) => (
                <td key={i} title={`${days[d]} ${hour(busy.firstHour + i)}: ${plural(n, "call")}`} className="h-7 rounded-[4px]" style={{ background: n ? `color-mix(in oklab, var(--primary) ${Math.round(12 + (n / peak.n) * 88)}%, var(--card))` : "var(--muted)" }}>
                  <span className="sr-only">{n}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground" aria-hidden>
        Fewer <span className="h-2 w-24 rounded-full" style={{ background: "linear-gradient(to right, var(--muted), var(--primary))" }} /> More calls
      </div>
    </>
  );
}

function Gaps({ business, gaps }: { business: Business; gaps: Gap[] }) {
  const settings = useSettings(business);
  const save = useSaveSettings(business);
  const close = useCloseGap(business);
  const [openId, setOpenId] = useState<string | null>(null);
  const [text, setText] = useState("");

  if (gaps.length === 0) return <p className="flex items-center gap-2 py-6 text-sm"><CircleCheck className="size-4 text-ok" aria-hidden /> Nothing waiting for an answer.</p>;

  const submit = (gap: Gap) => {
    if (!settings.data || !text.trim()) return;
    save.mutate({ knowledge: [...settings.data.knowledge, { id: `gap-${gap.id}`, title: gap.question, detail: text.trim() }] }, {
      onSuccess: () => { close.mutate(gap); setOpenId(null); setText(""); toast.success("Answer saved", { description: "The assistant will use it from the next call." }); },
      onError: (e) => toast.error("Answer not saved", { description: reason(e) }),
    });
  };

  return (
    <>
      <p className="text-sm text-muted-foreground">Answer one here and it&apos;s added to your topics in Settings.</p>
      <ul className="mt-3 divide-y rounded-xl border">
        {gaps.map((g) => (
          <li key={g.id} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="min-w-0 flex-1 basis-48 text-sm font-medium" lang={g.language}>{g.question}</p>
              <LanguageBadge language={g.language} />
              <span className="text-xs text-muted-foreground">Asked {g.asked === 1 ? "once" : `${g.asked} times`}</span>
              {openId !== g.id && (
                <span className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => { setOpenId(g.id); setText(""); }}>Answer</Button>
                  <Button size="sm" variant="ghost" onClick={() => close.mutate(g, { onError: (e) => toast.error("Question not removed", { description: reason(e) }) })}>Dismiss</Button>
                </span>
              )}
            </div>
            {openId === g.id && (
              <form onSubmit={(e) => { e.preventDefault(); submit(g); }} className="mt-3 space-y-2">
                <Textarea autoFocus rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="What should the assistant say?" aria-label={`Answer to: ${g.question}`} />
                <div className="flex gap-2">
                  <Button size="sm" type="submit" disabled={!text.trim() || save.isPending || !settings.data}>{save.isPending ? "Saving…" : "Save answer"}</Button>
                  <Button size="sm" type="button" variant="ghost" onClick={() => setOpenId(null)}>Cancel</Button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
