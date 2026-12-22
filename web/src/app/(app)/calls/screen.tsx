"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Phone, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useBusiness } from "@/components/app/business-context";
import { LanguageBadge, OutcomeChip, TestChip } from "@/components/app/chips";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, ErrorState } from "@/components/app/states";
import { CallDetailSheet } from "@/components/calls/call-detail";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useBookings, useCalls, viewState } from "@/hooks/use-data";
import { dayOffsetOf, formatCallTime, formatDuration, languageName, outcomeLabel, plural } from "@/lib/format";
import type { Call, Outcome } from "@/lib/types";
import { cn } from "@/lib/utils";

type SortKey = "time" | "caller" | "language" | "outcome" | "duration";
const columns: { key: SortKey; label: string; className?: string }[] = [
  { key: "time", label: "Time" },
  { key: "caller", label: "Caller" },
  { key: "language", label: "Language" },
  { key: "outcome", label: "Outcome" },
  { key: "duration", label: "Length", className: "text-right" },
];
const value = (c: Call, key: SortKey): string | number =>
  key === "time" ? c.startedAt : key === "caller" ? c.caller : key === "language" ? c.language : key === "outcome" ? outcomeLabel[c.outcome] : c.durationSec;

export default function CallsPage() {
  const { business } = useBusiness();
  const calls = useCalls(business);
  const bookings = useBookings(business);
  const [range, setRange] = useState("7");
  const [outcome, setOutcome] = useState("all");
  const [language, setLanguage] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "time", dir: "desc" });
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return (calls.data ?? [])
      .filter((c) => {
        const day = dayOffsetOf(c.startedAt);
        if (range === "0" ? day !== 0 : range === "1" ? day !== -1 : range === "7" ? day < -6 : false) return false;
        if (outcome !== "all" && c.outcome !== outcome) return false;
        if (language !== "all" && c.language !== language) return false;
        if (!q) return true;
        return c.summary.toLowerCase().includes(q) || (digits.length > 1 && c.caller.replace(/\D/g, "").includes(digits)) ||
          c.transcript.some((l) => l.text.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        const [x, y] = [value(a, sort.key), value(b, sort.key)];
        return (x < y ? -1 : x > y ? 1 : 0) * (sort.dir === "asc" ? 1 : -1);
      });
  }, [calls.data, range, outcome, language, query, sort]);

  const state = viewState(calls, !calls.data?.length);
  const filtered = range !== "7" || outcome !== "all" || language !== "all" || query.trim() !== "";
  const clear = () => { setRange("all"); setOutcome("all"); setLanguage("all"); setQuery(""); };
  const open = calls.data?.find((c) => c.id === openId) ?? null;
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "time" || key === "duration" ? "desc" : "asc" }));

  return (
    <>
      <PageHeader title="Calls" description="Every call the assistant answered, with its recording, transcript and summary." />

      {state === "error" ? (
        <ErrorState what="Your calls" onRetry={() => void calls.refetch()} />
      ) : state === "empty" ? (
        <EmptyState
          icon={Phone} title="No calls yet"
          body="Once your phone is forwarded, every answered call is listed here with a recording and a one-line summary."
          action={<Button asChild><Link href="/test-call">Test your assistant</Link></Button>}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2" role="search" aria-label="Filter calls">
            <div className="relative min-w-52 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search number or words said" aria-label="Search calls" className="pl-8" />
            </div>
            <Select value={range} onValueChange={setRange}>
              <SelectTrigger aria-label="Date range" className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Today</SelectItem>
                <SelectItem value="1">Yesterday</SelectItem>
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="all">All time</SelectItem>
              </SelectContent>
            </Select>
            <Select value={outcome} onValueChange={setOutcome}>
              <SelectTrigger aria-label="Outcome" className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All outcomes</SelectItem>
                {(Object.keys(outcomeLabel) as Outcome[]).filter((o) => business.demo || o !== "saved").map((o) => <SelectItem key={o} value={o}>{outcomeLabel[o]}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger aria-label="Language" className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Any language</SelectItem>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="es">Spanish</SelectItem>
              </SelectContent>
            </Select>
            <p className="ml-auto text-sm text-muted-foreground" aria-live="polite">{state === "loading" ? "" : plural(rows.length, "call")}</p>
          </div>

          {state === "loading" ? (
            <div role="status" className="space-y-2 rounded-2xl border bg-card p-4">
              {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
              <span className="sr-only">Loading calls</span>
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={SearchX} title="No calls match these filters"
              body="Try a wider date range or clear the search."
              action={filtered ? <Button variant="outline" onClick={clear}>Clear filters</Button> : undefined}
            />
          ) : (
            <>
              {/* Table on larger screens */}
              <div className="hidden overflow-hidden rounded-2xl border bg-card shadow-soft md:block">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                    <tr>
                      {columns.map((col) => {
                        const active = sort.key === col.key;
                        const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                        return (
                          <th key={col.key} scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={cn("px-4 py-2 font-medium", col.className)}>
                            <button
                              type="button" onClick={() => toggleSort(col.key)}
                              className={cn("inline-flex items-center gap-1 rounded outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring", active && "text-foreground")}
                            >
                              {col.label} <Icon className="size-3" aria-hidden />
                            </button>
                          </th>
                        );
                      })}
                      <th scope="col" className="px-4 py-2 font-medium">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((c) => (
                      <tr
                        key={c.id} onClick={() => setOpenId(c.id)}
                        className="cursor-pointer transition-colors hover:bg-accent/60 has-focus-visible:bg-accent/60"
                      >
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                          <button type="button" onClick={(e) => { e.stopPropagation(); setOpenId(c.id); }} className="rounded text-left font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Open call from ${c.caller}, ${formatCallTime(c.startedAt)}`}>
                            {formatCallTime(c.startedAt)}
                          </button>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">{c.caller} {c.test && <TestChip />}</td>
                        <td className="px-4 py-3"><span className="inline-flex items-center gap-2"><LanguageBadge language={c.language} /><span className="text-muted-foreground max-lg:hidden" aria-hidden>{languageName[c.language]}</span></span></td>
                        <td className="px-4 py-3"><OutcomeChip outcome={c.outcome} /></td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatDuration(c.durationSec)}</td>
                        <td className="max-w-0 w-full truncate px-4 py-3 text-muted-foreground">{c.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Cards on phones */}
              <ul className="space-y-2 md:hidden">
                {rows.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setOpenId(c.id)} className="w-full rounded-xl border bg-card p-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="flex items-center gap-2">
                        <span className="font-medium tabular-nums">{c.caller}</span>
                        {c.test && <TestChip />}
                        <LanguageBadge language={c.language} />
                        <span className="ml-auto text-xs text-muted-foreground tabular-nums">{formatDuration(c.durationSec)}</span>
                      </span>
                      <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                        {formatCallTime(c.startedAt)} <OutcomeChip outcome={c.outcome} />
                      </span>
                      <span className="mt-2 line-clamp-2 block text-sm text-muted-foreground">{c.summary}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <CallDetailSheet call={open} booking={bookings.data?.find((b) => b.callId === openId)} type={business.type} onClose={() => setOpenId(null)} />
    </>
  );
}
