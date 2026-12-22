"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";
import { keys } from "@/hooks/use-data";
import { realSource } from "@/lib/live/real-source";
import { demoSource, liveStore } from "@/lib/live/store";
import type { Booking, Business, Call } from "@/lib/types";

/**
 * Listens to the calls in progress at one business and keeps the rest of the app in step:
 * live calls go to the live store, finished calls and new bookings go into the cached lists,
 * and a booking raises a toast.
 */
export function LiveProvider({ business, children }: { business: Business; children: React.ReactNode }) {
  const client = useQueryClient();

  useEffect(() => {
    const { id, demo } = business;
    // The backend saves a call's summary a moment after it ends, so look again once that is done.
    const refresh = () => [keys.calls, keys.bookings, keys.followUps, keys.orders, keys.guests, keys.insights]
      .forEach((key) => void client.invalidateQueries({ queryKey: key(id) }));
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const stop = (demo ? demoSource : realSource).subscribe(business, (event) => {
      liveStore.apply(event);
      if (event.type === "booking.created") {
        client.setQueryData<Booking[]>(keys.bookings(id), (old) => (old ? [...old.filter((b) => b.id !== event.booking.id), event.booking] : old));
        toast.success(event.message, { description: `For ${event.booking.guest}, booked by the assistant just now.` });
      }
      if (event.type === "call.ended") {
        const { record } = event;
        if (record) client.setQueryData<Call[]>(keys.calls(id), (old) => (old ? [record, ...old] : old));
        else for (const ms of [500, 6000]) timers.add(setTimeout(refresh, ms));
      }
    });
    return () => {
      stop();
      timers.forEach(clearTimeout);
      liveStore.reset();
    };
  }, [business, client]);

  return <>{children}</>;
}
