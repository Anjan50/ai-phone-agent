"use client";

import { ChartColumn, CircleCheck, Clock, DollarSign, PhoneIncoming } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { LanguageBadge } from "@/components/app/chips";
import { PageHeader, Panel } from "@/components/app/page-header";
import { PreviewGate, PreviewNotice } from "@/components/app/preview-notice";
import { StatCard } from "@/components/app/stat-card";
import { EmptyState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useBookings, useCalls, usePreview, useSaveSettings, useSettings } from "@/hooks/use-data";
import { formatDurationWords, plural } from "@/lib/format";
import type { Gap, PreviewData } from "@/lib/preview-types";

const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export default function InsightsScreen() {
  const { business } = useBusiness();
  const calls = useCalls(business.id);
  const bookings = useBookings(business.id);
  const preview = usePreview(business.id);
  const motel = business.type === "motel";
  const [spend, setSpend] = useState(motel ? 72 : 28);

  const query = {
    isPending: calls.isPending || bookings.isPending || preview.isPending,
    isError: calls.isError || bookings.isError || preview.isError,
    refetch: () => { void calls.refetch(); void bookings.refetch(); void preview.refetch(); },
  };
  const list = calls.data ?? [];
  const byPhone = (bookings.data ?? []).filter((b) => b.callId);
  const units = byPhone.reduce((n, b) => n + (motel ? b.end - b.start : b.size), 0);
  const seconds = list.reduce((n, c) => n + c.durationSec, 0);

  return (
    <>
      <PageHeader title="Insights" description="What your phone did for the business over the last 7 days." />
      <PreviewNotice id="insights" />
      <PreviewGate query={query} what="Your insights">
        {list.length === 0 ? (
          <EmptyState icon={ChartColumn} title="Not enough calls yet" body="Insights appear after your first week of answered calls." />
        ) : (
          <div className="space-y-6">
            <section aria-label="Last 7 days" className="grid gap-4 md:grid-cols-3">
              <StatCard label="Estimated booking value" value={units * spend} format={money} icon={DollarSign} tone="brand" hint={`${plural(units, motel ? "night" : "guest")} booked by phone × $${spend}`} />
              <StatCard label="Missed calls saved" value={list.filter((c) => c.rescued).length} icon={PhoneIncoming} hint={`Out of ${plural(list.length, "call")}`} />
              <StatCard label="Time on the phone" value={seconds} format={formatDurationWords} icon={Clock} hint="Talking the assistant did for your staff" />
            </section>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label htmlFor="spend" className="font-medium">{motel ? "Average price per night" : "Average spend per guest"}</label>
              <span className="flex items-center gap-1.5">$<Input id="spend" type="number" min={0} max={999} value={spend} onChange={(e) => setSpend(Math.min(999, Math.max(0, Number(e.target.value) || 0)))} className="w-24 bg-card" /></span>
              <span className="text-muted-foreground">Change this to match your business. It&apos;s only used for the estimate.</span>
            </div>
            <div className="grid items-start gap-6 xl:grid-cols-2">
              <Panel title="When your phone rings"><BusyTimes busy={preview.data!.busy} /></Panel>
              <Panel title="Questions it couldn't answer"><Gaps businessId={business.id} gaps={preview.data!.gaps} onAnswered={(id) => preview.update((d) => ({ ...d, gaps: d.gaps.filter((g) => g.id !== id) }))} /></Panel>
            </div>
          </div>
        )}
      </PreviewGate>
    </>
  );
}

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hour = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

/** One hue, light to dark. Every cell also carries its number for hover and screen readers. */
function BusyTimes({ busy }: { busy: PreviewData["busy"] }) {
  const cells = busy.rows.flatMap((r, d) => r.map((n, i) => ({ d, n, h: busy.firstHour + i })));
  const peak = cells.reduce((a, b) => (b.n > a.n ? b : a));
  return (
    <>
      <p className="text-sm text-muted-foreground">Busiest on <span className="font-medium text-foreground">{days[peak.d]} at {hour(peak.h)}</span>, with about {plural(peak.n, "call")} an hour.</p>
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

function Gaps({ businessId, gaps, onAnswered }: { businessId: string; gaps: Gap[]; onAnswered: (id: string) => void }) {
  const settings = useSettings(businessId);
  const save = useSaveSettings();
  const [openId, setOpenId] = useState<string | null>(null);
  const [text, setText] = useState("");

  if (gaps.length === 0) return <p className="flex items-center gap-2 py-6 text-sm"><CircleCheck className="size-4 text-ok" aria-hidden /> Every question has an answer now.</p>;

  const submit = (gap: Gap) => {
    if (!settings.data || !text.trim()) return;
    save.mutate({ ...settings.data, knowledge: [...settings.data.knowledge, { id: `gap-${gap.id}`, title: gap.question, detail: text.trim() }] }, {
      onSuccess: () => { onAnswered(gap.id); setOpenId(null); setText(""); toast.success("Answer saved", { description: "The assistant will use it from the next call." }); },
      onError: () => toast.error("Answer not saved", { description: "Check your connection and save again." }),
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
              <span className="text-xs text-muted-foreground">{plural(g.asked, "caller")}</span>
              {openId !== g.id && <Button size="sm" variant="outline" onClick={() => { setOpenId(g.id); setText(""); }}>Answer</Button>}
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
