"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo } from "react";
import { useHydrated, useStored } from "@/hooks/use-browser";
import { useDemoBusinesses, useMe } from "@/hooks/use-data";
import { useIsDemo } from "@/hooks/use-session";
import { SignInNeeded } from "@/lib/backend";
import { setClock } from "@/lib/clock";
import type { Business } from "@/lib/types";

interface Value {
  business: Business;
  businesses: Business[];
  choose: (id: string) => void;
  person: { name: string; email: string };
}

const Ctx = createContext<Value | null>(null);
const demoPerson = { name: "Rosa Méndez", email: "" };

/** The location on screen. Everything in the owner app reads it from here. */
export function useBusiness(): Value {
  const value = useContext(Ctx);
  if (!value) throw new Error("useBusiness must be used inside the owner app");
  return value;
}

/** Loads the signed-in account, or the demo, and sends anyone who is in neither to the sign-in page. */
export function BusinessProvider({ children, fallback }: {
  children: React.ReactNode;
  fallback: (props: { state: "loading" | "error" | "none"; retry: () => void }) => React.ReactNode;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const demo = useIsDemo();
  const sample = useDemoBusinesses(hydrated && demo);
  const me = useMe(hydrated && !demo);
  const query = demo ? sample : me;
  const list = demo ? sample.data : me.data?.businesses;
  const person = demo ? demoPerson : me.data;
  const signedOut = !demo && me.error instanceof SignInNeeded;
  const [storedId, setStoredId] = useStored<string>("hostline.business", "");

  useEffect(() => {
    if (signedOut) router.replace("/login");
  }, [signedOut, router]);

  const value = useMemo(() => {
    if (!list?.length || !person || signedOut) return null;
    const business = list.find((b) => b.id === storedId) ?? list[0];
    setClock(business.demo ? null : business.timezone); // before any screen works out "today"
    return { business, businesses: list, choose: setStoredId, person };
  }, [list, person, signedOut, storedId, setStoredId]);

  if (!value) {
    const state = signedOut || query.isPending ? "loading" : list ? "none" : "error";
    return <>{fallback({ state, retry: () => void query.refetch() })}</>;
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
