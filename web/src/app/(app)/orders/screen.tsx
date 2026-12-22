"use client";

import { CircleX, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { TestChip } from "@/components/app/chips";
import { ConfirmButton } from "@/components/app/confirm-button";
import { PageHeader } from "@/components/app/page-header";
import { PreviewGate } from "@/components/app/preview-notice";
import { EmptyState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { useMoveOrder, useOrders, useSettings } from "@/hooks/use-data";
import { reason } from "@/lib/backend";
import { nowMinutes } from "@/lib/clock";
import { formatClock, formatDayRelative, money } from "@/lib/format";
import type { Order, OrderStage } from "@/lib/preview-types";
import { cn } from "@/lib/utils";

const columns: { stage: OrderStage; title: string; next: OrderStage; action: string; done: string }[] = [
  { stage: "new", title: "New", next: "preparing", action: "Start preparing", done: "is being prepared" },
  { stage: "preparing", title: "Preparing", next: "ready", action: "Mark as ready", done: "is ready" },
  { stage: "ready", title: "Ready for pickup", next: "collected", action: "Mark as collected", done: "was collected" },
];
const total = (o: Order) => o.items.reduce((n, i) => n + i.qty * i.price, 0);

export default function OrdersScreen() {
  const { business } = useBusiness();
  const query = useOrders(business);
  const save = useMoveOrder(business);
  const takes = !!useSettings(business).data?.menu.length;
  const orders = (query.data ?? []).filter((o) => o.stage !== "collected" && o.stage !== "cancelled").sort((a, b) => a.day - b.day || a.pickup - b.pickup);

  const move = (o: Order, stage: OrderStage, done: string) =>
    save.mutate({ id: o.id, stage }, {
      onSuccess: () => toast.success(`Order ${o.number} ${done}`),
      onError: (e) => toast.error(`Order ${o.number} not changed`, { description: reason(e) }),
    });

  return (
    <>
      <PageHeader title="Phone orders" description="Pickup orders the assistant took by phone, soonest first. Guests pay when they collect." />
      <PreviewGate query={query} what="Your orders">
        {business.type === "motel" ? (
          <EmptyState icon={ShoppingBag} title="Phone orders are for restaurants" body="Switch to a restaurant location to see this screen." />
        ) : orders.length === 0 && !takes ? (
          <EmptyState
            icon={ShoppingBag} title="Phone orders are off" body="Add the dishes people can order for pickup, with prices. The assistant then takes orders for those dishes only."
            action={<Button asChild><Link href="/settings#menu">Add your pickup menu</Link></Button>}
          />
        ) : orders.length === 0 ? (
          <EmptyState icon={ShoppingBag} title="No open orders" body="When a caller orders food for pickup, the ticket lands here." />
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {columns.map((c) => {
              const list = orders.filter((o) => o.stage === c.stage);
              return (
                <section key={c.stage} className="rounded-2xl bg-muted/70 p-3" aria-labelledby={`col-${c.stage}`}>
                  <h2 id={`col-${c.stage}`} className="flex items-center justify-between px-1 pb-3 text-sm font-semibold">{c.title} <span className="font-normal text-muted-foreground">{list.length}</span></h2>
                  <ul className="space-y-3">
                    {list.map((o) => {
                      const late = c.stage !== "ready" && (o.day < 0 || o.pickup - nowMinutes() <= 10);
                      return (
                        <li key={o.id} className="rounded-xl border bg-card p-4 shadow-soft">
                          <div className="flex items-baseline justify-between gap-3">
                            <p className="font-semibold">{o.name}</p>
                            <p className={cn("text-sm font-medium tabular-nums", late && "text-danger-ink")}>{o.day < 0 && `${formatDayRelative(o.day)}, `}{formatClock(o.pickup)}{late && <span className="block text-right text-xs">{o.day < 0 || o.pickup < nowMinutes() ? "Overdue" : "Due soon"}</span>}</p>
                          </div>
                          <p className="text-xs text-muted-foreground">Order {o.number}{o.phone && `, ${o.phone}`} {o.test && <TestChip />}</p>
                          <ul className="mt-3 space-y-1.5 text-sm">
                            {o.items.map((i, n) => (
                              <li key={n} className="flex gap-2">
                                <span className="w-5 shrink-0 font-semibold tabular-nums">{i.qty}</span>
                                <span className="flex-1">{i.name}{i.note && <span className="block text-xs font-medium text-pending-ink">{i.note}</span>}</span>
                                <span className="tabular-nums text-muted-foreground">{money(i.qty * i.price)}</span>
                              </li>
                            ))}
                          </ul>
                          <div className="mt-3 flex items-center justify-between border-t pt-3 text-sm">
                            <span className="text-muted-foreground">To pay, plus tax</span>
                            <span className="font-semibold tabular-nums">{money(total(o))}</span>
                          </div>
                          <Button size="sm" variant={c.stage === "new" ? "default" : "outline"} className="mt-3 w-full" onClick={() => move(o, c.next, c.done)}>{c.action}</Button>
                          <ConfirmButton
                            icon={CircleX} label="Cancel order" title={`Cancel order ${o.number}?`} action="Cancel order" className="mt-2 w-full border-0 text-muted-foreground"
                            body={`The order leaves the board. ${o.name} isn't told, so ring them if they don't know.`} onConfirm={() => move(o, "cancelled", "was cancelled")}
                          />
                        </li>
                      );
                    })}
                    {list.length === 0 && <li className="rounded-xl border border-dashed px-3 py-8 text-center text-sm text-muted-foreground">Nothing here</li>}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </PreviewGate>
    </>
  );
}
