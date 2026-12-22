"use client";

import { useStored } from "@/hooks/use-browser";
import { signOut } from "@/lib/backend";
import { home } from "@/lib/screens";

const DEMO = "hostline.demo";

/** True while looking at the made-up businesses instead of a real account. */
export const useIsDemo = () => useStored<"yes" | "no">(DEMO, "no")[0] === "yes";

/** Loads the page afresh, so nothing from one session is left in memory for the next person. */
function enter(demo: boolean, to: string) {
  try {
    window.localStorage.setItem(DEMO, demo ? "yes" : "no");
  } catch {
    /* private mode: the demo can't be remembered, but signing in still works */
  }
  window.location.assign(to);
}

export const openDemo = () => enter(true, "/dashboard");
/** Back to their own account, or to the sign-in page for a visitor. */
export const leaveDemo = () => enter(false, home);
export const signedIn = () => enter(false, home);

/** Returns what went wrong, or "" once signed out. */
export async function leave(): Promise<string> {
  const { error } = await signOut();
  if (!error) enter(false, "/login");
  return error;
}
