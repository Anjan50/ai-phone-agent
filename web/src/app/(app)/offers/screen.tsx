"use client";

import { Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { PageHeader } from "@/components/app/page-header";
import { PreviewGate } from "@/components/app/preview-notice";
import { EmptyState } from "@/components/app/states";
import { Field } from "@/components/settings/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useOffers } from "@/hooks/use-data";
import { reason } from "@/lib/backend";
import { money, plural } from "@/lib/format";
import type { Offer } from "@/lib/types";
import { cn } from "@/lib/utils";

const blank: Offer = { id: "", title: "", when: "", says: "", price: 0, on: true };

export default function OffersScreen() {
  const { business } = useBusiness();
  const query = useOffers(business);
  const offers = query.offers ?? [];
  const [editing, setEditing] = useState<Offer | null>(null);
  const motel = business.type === "motel";

  const save = async (next: Offer[], done: string) => {
    try {
      await query.save(next);
      toast.success(done);
      setEditing(null);
    } catch (e) {
      toast.error("Offers not saved", { description: reason(e) });
    }
  };
  const put = (o: Offer) =>
    save(o.id ? offers.map((x) => (x.id === o.id ? o : x)) : [...offers, { ...o, id: crypto.randomUUID() }], "Offer saved");

  return (
    <>
      <PageHeader
        title="Offers" description="Things the assistant may suggest. It suggests at most one per call, and takes no for an answer."
        actions={!!offers.length && <Button onClick={() => setEditing(blank)}><Plus aria-hidden /> Add offer</Button>}
      />
      <PreviewGate query={query} what="Your offers">
        {offers.length === 0 ? (
          <EmptyState
            icon={Tag} title="No offers yet"
            body={motel ? "A late check-out or a room upgrade, in your own words, at the moment you choose." : "A dessert or a set menu, in your own words, at the moment you choose."}
            action={<Button onClick={() => setEditing(blank)}><Plus aria-hidden /> Add your first offer</Button>}
          />
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground">{plural(offers.filter((o) => o.on).length, "offer")} switched on</p>
            <ul className="grid gap-4 md:grid-cols-2">
              {offers.map((o) => (
                <li key={o.id} className="flex flex-col rounded-2xl border bg-card p-5 shadow-soft">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="font-semibold">{o.title}{o.price > 0 && <span className="ml-2 font-normal text-muted-foreground">{money(o.price)}</span>}</h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">{o.when}</p>
                    </div>
                    <Switch
                      checked={o.on} disabled={query.saving} aria-label={`Suggest ${o.title}`}
                      onCheckedChange={(on) => void save(offers.map((x) => (x.id === o.id ? { ...x, on } : x)), on ? `The assistant will suggest “${o.title}”` : `“${o.title}” is off`)}
                    />
                  </div>
                  <p className={cn("mt-4 rounded-2xl rounded-br-md bg-brand-soft px-3.5 py-2.5 text-sm transition-opacity", !o.on && "opacity-60")}>&ldquo;{o.says}&rdquo;</p>
                  <div className="mt-3 flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(o)}><Pencil aria-hidden /> Edit<span className="sr-only"> {o.title}</span></Button>
                    <Button variant="ghost" size="sm" disabled={query.saving} onClick={() => void save(offers.filter((x) => x.id !== o.id), `“${o.title}” removed`)}><Trash2 aria-hidden /> Remove<span className="sr-only"> {o.title}</span></Button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </PreviewGate>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit offer" : "Add an offer"}</DialogTitle>
            <DialogDescription>The assistant stays close to your words. Only offer what you can always deliver.</DialogDescription>
          </DialogHeader>
          {editing && (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const text = (name: string) => String(f.get(name) ?? "").trim();
                void put({ ...editing, title: text("title"), when: text("when"), says: text("says"), price: Number(text("price")) || 0 });
              }}
            >
              <Field label="Name">{(p) => <Input {...p} name="title" required maxLength={80} defaultValue={editing.title} placeholder={motel ? "Late check-out" : "Add a dessert"} />}</Field>
              <Field label="When to suggest it">{(p) => <Input {...p} name="when" required maxLength={120} defaultValue={editing.when} placeholder={motel ? "When someone books two nights or more" : "When someone mentions a birthday"} />}</Field>
              <Field label="What to say">{(p) => <Textarea {...p} name="says" required maxLength={300} rows={3} defaultValue={editing.says} placeholder={motel ? "Would you like to keep the room until 2 PM on your last day?" : "Would you like us to bring out a flan with a candle?"} />}</Field>
              <Field label="Price in dollars" hint="Leave at 0 if it's free.">{(p) => <Input {...p} name="price" type="number" min={0} max={10000} step="0.01" defaultValue={editing.price} className="w-32" />}</Field>
              <DialogFooter><Button type="submit" disabled={query.saving}>{query.saving ? "Saving…" : "Save offer"}</Button></DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
