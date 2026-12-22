"use client";

import { Tag } from "lucide-react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { PageHeader } from "@/components/app/page-header";
import { PreviewGate, PreviewNotice } from "@/components/app/preview-notice";
import { EmptyState } from "@/components/app/states";
import { Switch } from "@/components/ui/switch";
import { usePreview } from "@/hooks/use-data";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function OffersScreen() {
  const { business } = useBusiness();
  const query = usePreview(business.id);
  const offers = query.data?.offers ?? [];
  const on = offers.filter((o) => o.on).length;
  const toggle = (id: string, title: string, next: boolean) => {
    query.update((d) => ({ ...d, offers: d.offers.map((o) => (o.id === id ? { ...o, on: next } : o)) }));
    toast.success(next ? `The assistant will suggest “${title}”` : `“${title}” is off`);
  };
  return (
    <>
      <PageHeader title="Offers" description="Things the assistant may suggest. It suggests at most one per call, and takes no for an answer." />
      <PreviewNotice id="offers" />
      <PreviewGate query={query} what="Your offers">
        {offers.length === 0 ? (
          <EmptyState icon={Tag} title="No offers yet" body="Add your menu or room types first. Then you can choose what the assistant suggests." />
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground">{plural(on, "offer")} switched on</p>
            <ul className="grid gap-4 md:grid-cols-2">
              {offers.map((o) => (
                <li key={o.id} className="flex flex-col rounded-2xl border bg-card p-5 shadow-soft">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="font-semibold">{o.title}{o.price > 0 && <span className="ml-2 font-normal text-muted-foreground">${o.price}</span>}</h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">{o.when}</p>
                    </div>
                    <Switch checked={o.on} onCheckedChange={(v) => toggle(o.id, o.title, v)} aria-label={`Suggest ${o.title}`} />
                  </div>
                  <p className={cn("mt-4 rounded-2xl rounded-br-md bg-brand-soft px-3.5 py-2.5 text-sm transition-opacity", !o.on && "opacity-60")}>&ldquo;{o.says}&rdquo;</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </PreviewGate>
    </>
  );
}
