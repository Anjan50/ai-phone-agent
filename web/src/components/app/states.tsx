import { CircleAlert, RefreshCw, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Nothing here yet. Says what will appear and offers the next step. */
export function EmptyState({ icon: Icon, title, body, action, className }: {
  icon: LucideIcon; title: string; body: string; action?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 px-6 py-12 text-center", className)}>
      <span className="mb-4 flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Something did not load. Says what, and offers another try. */
export function ErrorState({ what, hint = "Your calls are still being answered. This is only the screen. Check your connection and try again.", onRetry, className }: {
  what: string; hint?: string; onRetry?: () => void; className?: string;
}) {
  return (
    <div role="alert" className={cn("flex flex-col items-center justify-center rounded-2xl border bg-card px-6 py-12 text-center", className)}>
      <span className="mb-4 flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-ink">
        <CircleAlert className="size-5" aria-hidden />
      </span>
      <h3 className="text-base font-semibold">{what} didn&apos;t load</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        {hint}
      </p>
      {onRetry && (
        <Button variant="outline" className="mt-5" onClick={onRetry}>
          <RefreshCw aria-hidden /> Try again
        </Button>
      )}
    </div>
  );
}

export function CardSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-3 rounded-2xl border bg-card p-5", className)} aria-hidden>
      <Skeleton className="h-4 w-1/3" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}

export function Loading({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-label={label}>
      {children}
      <span className="sr-only">{label}</span>
    </div>
  );
}
