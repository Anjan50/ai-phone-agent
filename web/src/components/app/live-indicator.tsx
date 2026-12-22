import { cn } from "@/lib/utils";

/** The pulsing blue dot that means "happening right now". */
export function LiveDot({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full bg-live animate-live", className)} />;
}

export function LiveIndicator({ label = "Live", className }: { label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-live-ink", className)}>
      <LiveDot />
      {label}
    </span>
  );
}
