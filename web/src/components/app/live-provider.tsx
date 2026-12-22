"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";
import { keys } from "@/hooks/use-data";
import { liveSource, liveStore } from "@/lib/live/store";
import type { Booking, Business, Call } from "@/lib/types";

/**
 * Listens to the live stream for one business and keeps the rest of the app in step:
 * live calls go to the live store, finished calls and new bookings go into the cached lists,
 * and a booking raises a toast.
 */
export function LiveProvider({ business, children }: { business: Business; children: React.ReactNode }) {
  const client = useQueryClient();
  const { id: businessId, demo } = business;

  useEffect(() => {
    if (!demo) return; // the only live stream so far is the made-up one
    const stop = liveSource.subscribe(businessId, (event) => {
      liveStore.apply(event);
      if (event.type === "booking.created") {
        client.setQueryData<Booking[]>(keys.bookings(businessId), (old) => (old ? [...old, event.booking] : old));
        toast.success(event.message, { description: `For ${event.booking.guest}, booked by the assistant just now.` });
      }
      if (event.type === "call.ended") {
        client.setQueryData<Call[]>(keys.calls(businessId), (old) => (old ? [event.record, ...old] : old));
      }
    });
    return () => {
      stop();
      liveStore.reset();
    };
  }, [businessId, client, demo]);

  return <>{children}</>;
}
