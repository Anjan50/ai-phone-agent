"use client";

import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@/lib/api";
import * as backend from "@/lib/backend";
import type { FollowUp, GuestPatch, NewBooking, SettingsPatch } from "@/lib/backend";
import { planFrom } from "@/lib/floor";
import type { Gap, Guest, Insights, Order, OrderStage, PreviewData } from "@/lib/preview-types";
import type { Business, Offer } from "@/lib/types";

export const keys = {
  businesses: ["businesses"] as const,
  me: ["me"] as const,
  calls: (id: string) => ["calls", id] as const,
  bookings: (id: string) => ["bookings", id] as const,
  floorPlans: (id: string) => ["floorPlans", id] as const,
  settings: (id: string) => ["settings", id] as const,
  preview: (id: string) => ["preview", id] as const,
  followUps: (id: string) => ["followUps", id] as const,
  call: (id: string) => ["call", id] as const,
  guests: (id: string) => ["guests", id] as const,
  insights: (id: string) => ["insights", id] as const,
  orders: (id: string) => ["orders", id] as const,
};

export const useDemoBusinesses = (enabled: boolean) => useQuery({ queryKey: keys.businesses, queryFn: api.fetchBusinesses, enabled });
// Retrying can't fix a missing sign-in, so say so at once.
const retry = (count: number, error: Error) => !(error instanceof backend.SignInNeeded) && count < 2;

export const useMe = (enabled: boolean) => useQuery({ queryKey: keys.me, queryFn: backend.fetchMe, retry, enabled });

/**
 * One list or record for the business on screen: made up in the demo, from the backend otherwise.
 * Real data is fetched again every so often, because calls change it while the page is open.
 */
const useOwn = <T>(business: Business, key: (id: string) => readonly string[], demo: () => Promise<T>, real: () => Promise<T>, everySeconds = 60) =>
  useQuery({ queryKey: key(business.id), queryFn: business.demo ? demo : real, retry, refetchInterval: business.demo ? false : everySeconds * 1000 });

export const useCalls = (b: Business) => useOwn(b, keys.calls, () => api.fetchCalls(b.id), () => backend.fetchCalls(b));
export const useBookings = (b: Business) => useOwn(b, keys.bookings, () => api.fetchBookings(b.id), () => backend.fetchBookings(b), 30);
export const useFloorPlans = (b: Business) => useOwn(b, keys.floorPlans, () => api.fetchFloorPlans(b.id), async () => planFrom(await backend.fetchSettings(b)), 600);
/** Not fetched on a timer: a form is usually open on it. */
export const useSettings = (b: Business) => useQuery({ queryKey: keys.settings(b.id), queryFn: () => (b.demo ? api.fetchSettings(b.id) : backend.fetchSettings(b)), retry });

export function useSaveSettings(business: Business) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: SettingsPatch) => (business.demo ? api.saveSettings(business.id, patch) : backend.saveSettings(business, patch)),
    onSuccess: (saved, patch) => {
      client.setQueryData(keys.settings(business.id), saved);
      if (business.demo) return;
      void client.invalidateQueries({ queryKey: keys.floorPlans(business.id) });
      void client.invalidateQueries({ queryKey: keys.bookings(business.id) }); // new tables may have been given out
      if (patch.profile) void client.invalidateQueries({ queryKey: keys.me });
    },
  });
}

/** Changing or adding bookings. Real accounts only. */
export function useBookingActions(business: Business) {
  const client = useQueryClient();
  const onSuccess = () => client.invalidateQueries({ queryKey: keys.bookings(business.id) });
  return {
    add: useMutation({ mutationFn: (b: NewBooking) => backend.addBooking(business, b), onSuccess }),
    cancel: useMutation({ mutationFn: backend.cancelBooking, onSuccess }),
    move: useMutation({ mutationFn: ({ id, spot }: { id: string; spot: string }) => backend.moveBooking(id, spot), onSuccess }),
  };
}

export function useDeleteCall(business: Business) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: backend.deleteCall,
    onSuccess: () => Promise.all([keys.calls, keys.bookings, keys.followUps, keys.insights].map((key) => client.invalidateQueries({ queryKey: key(business.id) }))),
  });
}

export const useFollowUps = (business: Business) =>
  useOwn(business, keys.followUps, () => api.fetchFollowUps(business.id), () => backend.fetchFollowUps(business), 15);

export const useCall = (id: string | null, business: Business) =>
  useQuery({ queryKey: keys.call(id ?? ""), queryFn: () => (business.demo ? api.fetchCall(id!) : backend.fetchCall(id!, business)), enabled: id !== null, retry });

export function useSetFollowUpDone(business: Business) {
  const client = useQueryClient();
  const key = keys.followUps(business.id);
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => (business.demo ? api : backend).setFollowUpDone(id, done),
    onSuccess: async ({ id, done }) => {
      await client.cancelQueries({ queryKey: key }); // an older list must not undo this
      client.setQueryData<FollowUp[]>(key, (list) => list?.map((f) => (f.id === id ? { ...f, done } : f)));
    },
  });
}

/** Sample data for the demo's extra screens, and a way to change it on screen. */
export function usePreview(id: string) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: keys.preview(id), queryFn: () => api.fetchPreview(id) });
  return { ...query, update: (change: (data: PreviewData) => PreviewData) => updatePreview(client, id, change) };
}

function updatePreview(client: QueryClient, id: string, change: (data: PreviewData) => PreviewData) {
  void api.fetchPreview(id).then((current) => {
    const next = change(current);
    api.savePreview(next);
    client.setQueryData(keys.preview(id), next);
  });
}

/**
 * Changes one list on screen at once, then saves it. If saving fails, the list goes back to how it was
 * and `onError` is told why.
 */
function useListChange<T, A>(business: Business, key: (id: string) => readonly string[], show: (list: T, change: A) => T, save: (change: A) => Promise<unknown>, demo: (change: A) => (d: PreviewData) => PreviewData) {
  const client = useQueryClient();
  const queryKey = key(business.id);
  return useMutation({
    mutationFn: async (change: A) => {
      if (business.demo) updatePreview(client, business.id, demo(change));
      else await save(change);
    },
    onMutate: async (change: A) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData<T>(queryKey);
      client.setQueryData<T>(queryKey, (list) => list && show(list, change));
      return before;
    },
    onError: (_e, _change, before) => client.setQueryData(queryKey, before),
  });
}

export const useGuests = (b: Business) => useOwn(b, keys.guests, async () => (await api.fetchPreview(b.id)).guests, () => backend.fetchGuests(b));
/** `forget` removes the guest and their calls. */
export function useChangeGuest(business: Business) {
  type Change = { id: string } & ({ patch: GuestPatch } | { forget: true });
  const show = (list: Guest[], c: Change) => ("forget" in c ? list.filter((g) => g.id !== c.id) : list.map((g) => (g.id === c.id ? { ...g, ...c.patch } : g)));
  return useListChange<Guest[], Change>(business, keys.guests, show, (c) => ("forget" in c ? backend.forgetGuest(c.id) : backend.changeGuest(c.id, c.patch)),
    (c) => (d) => ({ ...d, guests: show(d.guests, c) }));
}

export const useOrders = (b: Business) => useOwn(b, keys.orders, async () => (await api.fetchPreview(b.id)).orders, () => backend.fetchOrders(b), 10);
export function useMoveOrder(business: Business) {
  type Change = { id: string; stage: OrderStage };
  const show = (list: Order[], c: Change) => list.map((o) => (o.id === c.id ? { ...o, stage: c.stage } : o));
  return useListChange<Order[], Change>(business, keys.orders, show, (c) => backend.moveOrder(business, c.id, c.stage), (c) => (d) => ({ ...d, orders: show(d.orders, c) }));
}

export const useInsights = (b: Business) => useOwn(b, keys.insights, () => api.fetchInsights(b), () => backend.fetchInsights(b), 300);
export function useCloseGap(business: Business) {
  const without = (gaps: Gap[], gap: Gap) => gaps.filter((g) => g.id !== gap.id);
  return useListChange<Insights, Gap>(business, keys.insights, (i, gap) => ({ ...i, gaps: without(i.gaps, gap) }), (gap) => backend.closeGap(business, gap),
    (gap) => (d) => ({ ...d, gaps: without(d.gaps, gap) }));
}

/** Offers are part of the settings, except in the demo. */
export function useOffers(business: Business) {
  const client = useQueryClient();
  const sample = useQuery({ queryKey: keys.preview(business.id), queryFn: () => api.fetchPreview(business.id), enabled: !!business.demo });
  const settings = useSettings(business);
  const save = useSaveSettings(business);
  const query = business.demo ? sample : settings;
  return {
    isPending: query.isPending, isError: query.isError, refetch: query.refetch, saving: save.isPending,
    offers: business.demo ? sample.data?.offers : settings.data?.offers,
    save: async (offers: Offer[]) => {
      if (business.demo) updatePreview(client, business.id, (d) => ({ ...d, offers }));
      else await save.mutateAsync({ offers });
    },
  };
}

/** One word for what a screen should show. */
export function viewState(q: { isPending: boolean; isError: boolean }, isEmpty: boolean): "loading" | "error" | "empty" | "ready" {
  if (q.isError) return "error";
  if (q.isPending) return "loading";
  return isEmpty ? "empty" : "ready";
}
