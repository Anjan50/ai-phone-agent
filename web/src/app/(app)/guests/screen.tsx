"use client";

import { Search, UserRound } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { LanguageBadge } from "@/components/app/chips";
import { PageHeader } from "@/components/app/page-header";
import { PreviewGate, PreviewNotice } from "@/components/app/preview-notice";
import { EmptyState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { usePreview } from "@/hooks/use-data";
import { formatCallTime, plural } from "@/lib/format";
import type { Guest } from "@/lib/preview-types";

export default function GuestsScreen() {
  const { business } = useBusiness();
  const query = usePreview(business.id);
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const word = business.type === "motel" ? "stay" : "visit";
  const guests = query.data?.guests ?? [];
  const q = search.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const shown = guests.filter((g) => !q || g.name.toLowerCase().includes(q) || g.notes.toLowerCase().includes(q) || (digits.length > 2 && g.phone.replace(/\D/g, "").includes(digits)));
  const open = guests.find((g) => g.id === openId) ?? null;
  const change = (id: string, patch: Partial<Guest>) => query.update((d) => ({ ...d, guests: d.guests.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
  const route = (g: Guest, on: boolean) => {
    change(g.id, { staffFirst: on });
    toast.success(on ? `${g.name} will ring your staff first` : `The assistant will answer ${g.name}`);
  };

  return (
    <>
      <PageHeader title="Guests" description="People who have called before. The assistant knows them by their number." />
      <PreviewNotice id="guests" />
      <PreviewGate query={query} what="Your guests">
        {guests.length === 0 ? (
          <EmptyState icon={UserRound} title="No guests yet" body="Each caller who books is added here, with what the assistant learned about them." />
        ) : (
          <>
            <div className="relative mb-4 max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, number or note" aria-label="Search guests" className="bg-card pl-9" />
            </div>
            <ul className="divide-y rounded-2xl border bg-card shadow-soft">
              {shown.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5">
                  <button type="button" onClick={() => setOpenId(g.id)} className="min-w-0 flex-1 basis-56 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex items-center gap-2 font-medium underline-offset-4 hover:underline">{g.name} <LanguageBadge language={g.language} /></span>
                    <span className="block truncate text-sm text-muted-foreground">{g.notes || "No notes yet"}</span>
                  </button>
                  <span className="w-20 text-sm tabular-nums">{plural(g.visits, word)}</span>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch size="sm" checked={g.staffFirst} onCheckedChange={(on) => route(g, on)} aria-label={`Ring staff first for ${g.name}`} />
                    <span className={g.staffFirst ? "font-medium" : "text-muted-foreground"}>Ring staff first</span>
                  </label>
                </li>
              ))}
              {shown.length === 0 && <li className="px-5 py-10 text-center text-sm text-muted-foreground">No guest matches &ldquo;{search}&rdquo;.</li>}
            </ul>
          </>
        )}
      </PreviewGate>

      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          {open && <GuestDetail key={open.id} guest={open} word={word} onSave={(notes) => { change(open.id, { notes }); toast.success("Notes saved"); }} onRoute={(on) => route(open, on)} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

function GuestDetail({ guest, word, onSave, onRoute }: { guest: Guest; word: string; onSave: (notes: string) => void; onRoute: (on: boolean) => void }) {
  const [notes, setNotes] = useState(guest.notes);
  return (
    <>
      <SheetHeader className="border-b px-5 py-4">
        <SheetTitle className="flex items-center gap-2 text-lg">{guest.name} <LanguageBadge language={guest.language} /></SheetTitle>
        <SheetDescription className="tabular-nums">{guest.phone}</SheetDescription>
      </SheetHeader>
      <div className="space-y-6 px-5 py-5">
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div><dt className="text-xs text-muted-foreground">History</dt><dd className="font-medium">{plural(guest.visits, word)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Last seen</dt><dd className="font-medium">{formatCallTime(guest.lastSeen)}</dd></div>
        </dl>
        <div className="space-y-2">
          <label htmlFor="notes" className="text-sm font-medium">Notes for the assistant</label>
          <Textarea id="notes" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} aria-describedby="notes-h" />
          <p id="notes-h" className="text-xs text-muted-foreground">It uses these to help the guest, and never reads them out.</p>
          <Button size="sm" disabled={notes === guest.notes} onClick={() => onSave(notes)}>Save notes</Button>
        </div>
        <label className="flex items-start justify-between gap-6 rounded-xl border p-4">
          <span><span className="block text-sm font-medium">Ring staff first</span><span className="block text-sm text-muted-foreground">This guest skips the assistant. If nobody picks up, the assistant answers.</span></span>
          <Switch checked={guest.staffFirst} onCheckedChange={onRoute} />
        </label>
        <div className="rounded-xl bg-muted p-4 text-sm">
          <p className="text-xs text-muted-foreground">How the assistant would greet them</p>
          <p className="mt-1">{guest.language === "es" ? `Hola, ${guest.name.split(" ")[0]}. Soy el asistente de IA. ¿En qué le puedo ayudar?` : `Hi ${guest.name.split(" ")[0]}, I'm the AI assistant. Good to hear from you again. How can I help?`}</p>
        </div>
      </div>
    </>
  );
}
