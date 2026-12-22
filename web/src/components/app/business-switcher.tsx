"use client";

import { BedDouble, Check, ChevronsUpDown, Plus, Utensils } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Business } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useBusiness } from "./business-context";

export function BusinessIcon({ type, className }: { type: Business["type"]; className?: string }) {
  const Icon = type === "motel" ? BedDouble : Utensils;
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-ink", className)}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

/** Pick which location you are looking at. */
export function BusinessSwitcher({ compact }: { compact?: boolean }) {
  const { business, businesses, choose } = useBusiness();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex w-full items-center gap-2.5 rounded-xl border bg-card p-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
          compact && "w-auto border-transparent bg-transparent p-1",
        )}
        aria-label={`Location: ${business.name}. Change location`}
      >
        <BusinessIcon type={business.type} />
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{business.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{business.city}</span>
          </span>
        )}
        {!compact && <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Your locations</DropdownMenuLabel>
        {businesses.map((b) => (
          <DropdownMenuItem key={b.id} onSelect={() => choose(b.id)} className="gap-2.5 py-2">
            <BusinessIcon type={b.type} className="size-7" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{b.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{b.isNew ? "Not set up yet" : b.city}</span>
            </span>
            {b.id === business.id && <Check className="size-4 text-primary" aria-label="Selected" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled className="gap-2.5">
          <Plus className="size-4" aria-hidden /> Add a location
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
