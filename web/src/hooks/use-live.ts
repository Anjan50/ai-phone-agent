"use client";

import { useSyncExternalStore } from "react";
import { liveStore } from "@/lib/live/store";
import type { LiveCall, LiveHold, LiveLine } from "@/lib/live/types";

const NONE: never[] = [];

/** Calls in progress for the business on screen. Fed by liveSource in src/lib/live/store.ts. */
export function useLiveCalls(): LiveCall[] {
  return useSyncExternalStore(liveStore.subscribe, liveStore.getCalls, () => NONE);
}

/** The transcript of one live call, growing as the caller and the assistant speak. */
export function useLiveTranscript(callId: string | null | undefined): LiveLine[] {
  return useSyncExternalStore(liveStore.subscribe, () => liveStore.getTranscript(callId), () => NONE);
}

/** Tables or rooms the assistant is checking right now. They pulse blue on the map. */
export function useLiveHolds(): LiveHold[] {
  return useSyncExternalStore(liveStore.subscribe, liveStore.getHolds, () => NONE);
}

/** The most recent booking made on a live call, so the map can play its confirmation once. */
export function useLastLiveBooking() {
  return useSyncExternalStore(liveStore.subscribe, liveStore.getLastBooking, () => null);
}
