"use client";

import { createContext, useContext, useMemo } from "react";
import { useBusinesses } from "@/hooks/use-data";
import { useStored } from "@/hooks/use-browser";
import type { Business } from "@/lib/types";

interface Value {
  business: Business;
  businesses: Business[];
  choose: (id: string) => void;
}

const Ctx = createContext<Value | null>(null);

/** The location on screen. Everything in the owner app reads it from here. */
export function useBusiness(): Value {
  const value = useContext(Ctx);
  if (!value) throw new Error("useBusiness must be used inside the owner app");
  return value;
}

export function BusinessProvider({ children, fallback }: {
  children: React.ReactNode;
  fallback: (state: { isError: boolean; retry: () => void }) => React.ReactNode;
}) {
  const query = useBusinesses();
  const [storedId, setStoredId] = useStored<string>("hostline.business", "");
  const value = useMemo(() => {
    const list = query.data;
    if (!list?.length) return null;
    return { business: list.find((b) => b.id === storedId) ?? list[0], businesses: list, choose: setStoredId };
  }, [query.data, storedId, setStoredId]);

  if (!value) return <>{fallback({ isError: query.isError, retry: () => void query.refetch() })}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
