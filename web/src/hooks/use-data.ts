"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@/lib/api";
import * as backend from "@/lib/backend";
import type { PreviewData } from "@/lib/preview-types";
import type { FollowUp } from "@/lib/backend";
import type { Business, Settings } from "@/lib/types";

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
};

export const useDemoBusinesses = (enabled: boolean) => useQuery({ queryKey: keys.businesses, queryFn: api.fetchBusinesses, enabled });
export const useCalls = (id: string) => useQuery({ queryKey: keys.calls(id), queryFn: () => api.fetchCalls(id) });
export const useBookings = (id: string) => useQuery({ queryKey: keys.bookings(id), queryFn: () => api.fetchBookings(id) });
export const useFloorPlans = (id: string) => useQuery({ queryKey: keys.floorPlans(id), queryFn: () => api.fetchFloorPlans(id) });
export const useSettings = (id: string) => useQuery({ queryKey: keys.settings(id), queryFn: () => api.fetchSettings(id) });

export function useSaveSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (next: Settings) => api.saveSettings(next),
    onSuccess: (saved) => client.setQueryData(keys.settings(saved.businessId), saved),
  });
}

// Real data from the backend. Retrying can't fix a missing sign-in, so say so at once.
const retry = (count: number, error: Error) => !(error instanceof backend.SignInNeeded) && count < 2;

export const useMe = (enabled: boolean) => useQuery({ queryKey: keys.me, queryFn: backend.fetchMe, retry, enabled });

export const useFollowUps = (business: Business) =>
  useQuery({ queryKey: keys.followUps(business.id), queryFn: () => (business.demo ? api.fetchFollowUps(business.id) : backend.fetchFollowUps(business)), retry, refetchInterval: business.demo ? false : 15_000 });

export const useCall = (id: string | null, business: Business) =>
  useQuery({ queryKey: keys.call(id ?? ""), queryFn: () => (business.demo ? api.fetchCall(id!) : backend.fetchCall(id!, business.timezone)), enabled: id !== null, retry });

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

/** Sample data for a preview feature, and a way to change it on screen. */
export function usePreview(id: string) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: keys.preview(id), queryFn: () => api.fetchPreview(id) });
  const update = (change: (data: PreviewData) => PreviewData) => {
    const current = client.getQueryData<PreviewData>(keys.preview(id));
    if (!current) return;
    const next = change(current);
    api.savePreview(next);
    client.setQueryData(keys.preview(id), next);
  };
  return { ...query, update };
}

/** One word for what a screen should show. */
export function viewState(q: { isPending: boolean; isError: boolean }, isEmpty: boolean): "loading" | "error" | "empty" | "ready" {
  if (q.isError) return "error";
  if (q.isPending) return "loading";
  return isEmpty ? "empty" : "ready";
}
