"use client";

import { Search, UserRound, UserX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { ConfirmButton } from "@/components/app/confirm-button";
import { LanguageBadge } from "@/components/app/chips";
import { PageHeader } from "@/components/app/page-header";
import { PreviewGate } from "@/components/app/preview-notice";
import { EmptyState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useChangeGuest, useGuests } from "@/hooks/use-data";
import { reason } from "@/lib/backend";
import { formatCallTime, plural } from "@/lib/format";
import type { Guest } from "@/lib/preview-types";

export default function GuestsScreen() {
  const { business } = useBusiness();
  const query = useGuests(business);
  const save = useChangeGuest(business);
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const word = business.type === "motel" ? "stay" : "visit";
  const guests = query.data ?? [];
  const q = search.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const shown = guests.filter((g) => !q || g.name.toLowerCase().includes(q) || g.notes.toLowerCase().includes(q) || (digits.length > 2 && g.phone.replace(/\D/g, "").includes(digits)));
  const open = guests.find((g) => g.id === openId) ?? null;
  const failed = (e: Error) => toast.error("Guest not changed", { description: reason(e) });
  const change = (id: string, patch: Partial<Pick<Guest, "notes" | "name" | "staffFirst">>, done: string) =>
    save.mutate({ id, patch }, { onSuccess: () => toast.success(done), onError: failed });
  const route = (g: Guest, on: boolean) => change(g.id, { staffFirst: on }, on ? `${called(g)} will ring your staff first` : `The assistant will answer ${called(g)}`);
  const forget = (g: Guest) => {
    setOpenId(null);
    save.mutate({ id: g.id, forget: true }, { onSuccess: () => toast.success(`${called(g)} was deleted`), onError: failed });
  };

  return (
    <>
      <PageHeader title="Guests" description="People who have called before. The assistant knows them by their number." />
      <PreviewGate query={query} what="Your guests">
        {guests.length === 0 ? (
          <EmptyState icon={UserRound} title="No guests yet" body="Everyone who calls is added here, so the assistant knows them next time." />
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
                    <span className="flex items-center gap-2 font-medium underline-offset-4 hover:underline">{called(g)} <LanguageBadge language={g.language} /></span>
                    <span className="block truncate text-sm text-muted-foreground">{g.notes || (g.name ? g.phone : "No name yet")}</span>
                  </button>
                  <span className="w-20 text-sm tabular-nums">{plural(g.visits, word)}</span>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch size="sm" checked={g.staffFirst} onCheckedChange={(on) => route(g, on)} aria-label={`Ring staff first for ${called(g)}`} />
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
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          {open && <GuestDetail key={open.id} guest={open} word={word} onSave={(patch) => change(open.id, patch, "Guest saved")} onRoute={(on) => route(open, on)} onForget={() => forget(open)} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

/** Their name, or their number until they give one. */
const called = (g: Guest) => g.name || g.phone;

function GuestDetail({ guest, word, onSave, onRoute, onForget }: {
  guest: Guest; word: string; onSave: (patch: { name: string; notes: string }) => void; onRoute: (on: boolean) => void; onForget: () => void;
}) {
  const [name, setName] = useState(guest.name);
  const [notes, setNotes] = useState(guest.notes);
  return (
    <>
      <SheetHeader className="border-b px-5 py-4">
        <SheetTitle className="flex items-center gap-2 text-lg">{called(guest)} <LanguageBadge language={guest.language} /></SheetTitle>
        <SheetDescription className="tabular-nums">{guest.phone}</SheetDescription>
      </SheetHeader>
      <div className="space-y-6 px-5 py-5">
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div><dt className="text-xs text-muted-foreground">Booked</dt><dd className="font-medium">{plural(guest.visits, word)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Last seen</dt><dd className="font-medium">{formatCallTime(guest.lastSeen)}</dd></div>
        </dl>
        <div className="space-y-2">
          <label htmlFor="name" className="text-sm font-medium">Name</label>
          <Input id="name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-2">
          <label htmlFor="notes" className="text-sm font-medium">Notes for the assistant</label>
          <Textarea id="notes" rows={4} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} aria-describedby="notes-h" />
          <p id="notes-h" className="text-xs text-muted-foreground">It uses these to help the guest, and is told never to read them out.</p>
          <Button size="sm" disabled={notes === guest.notes && name.trim() === guest.name} onClick={() => onSave({ name: name.trim(), notes })}>Save guest</Button>
        </div>
        <label className="flex items-start justify-between gap-6 rounded-xl border p-4">
          <span><span className="block text-sm font-medium">Ring staff first</span><span className="block text-sm text-muted-foreground">This guest skips the assistant. If nobody picks up, the assistant answers.</span></span>
          <Switch checked={guest.staffFirst} onCheckedChange={onRoute} />
        </label>
        <div>
          <h3 className="text-sm font-medium">Delete everything about this guest</h3>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">For when someone asks you to. Bookings still to come are kept, so you know who is arriving.</p>
          <ConfirmButton
            icon={UserX} label="Delete this guest" title={`Delete ${called(guest)}?`} action="Delete guest" onConfirm={onForget}
            body="Their name, notes, calls, recordings, messages and past bookings are deleted for good. Bookings still to come stay until you cancel them."
          />
        </div>
      </div>
    </>
  );
}
