"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((l) => l()), 1000);
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** The current time in whole seconds, updating once a second. 0 on the server. */
export function useNowSeconds(): number {
  return useSyncExternalStore(subscribe, () => Math.floor(Date.now() / 1000), () => 0);
}

/** Seconds since a moment (epoch milliseconds), ticking up. */
export function useElapsed(sinceMs: number): number {
  const now = useNowSeconds();
  return now === 0 ? 0 : Math.max(0, now - Math.floor(sinceMs / 1000));
}
