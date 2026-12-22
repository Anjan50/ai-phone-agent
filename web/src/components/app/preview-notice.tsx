"use client";

import { ChevronDown, Construction } from "lucide-react";
import Link from "next/link";
import { ErrorState, CardSkeleton } from "@/components/app/states";
import { featureById, type FeatureId } from "@/lib/features";
import { cn } from "@/lib/utils";

/** Marks something that is designed but not built. */
export function PreviewTag({ className }: { className?: string }) {
  return <span className={cn("rounded-full bg-pending-soft px-2 py-0.5 text-[11px] font-medium text-pending-ink", className)}>Preview</span>;
}

/** Sits at the top of a preview screen: says it isn't connected, and why the feature is here. */
export function PreviewNotice({ id }: { id: FeatureId }) {
  const f = featureById(id);
  return (
    <details className="group mb-6 rounded-2xl border border-pending/40 bg-pending-soft/60 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <Construction className="size-4 shrink-0 text-pending-ink" aria-hidden />
        <span className="flex-1"><span className="font-semibold">Preview, not connected yet.</span> You can click around on sample data.</span>
        <span className="hidden text-pending-ink sm:inline">About this feature</span>
        <ChevronDown className="size-4 shrink-0 text-pending-ink transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="grid gap-4 border-t border-pending/30 px-4 py-4 md:grid-cols-3">
        <div><p className="font-semibold">What it does</p><p className="mt-1 text-foreground/80">{f.what}</p></div>
        <div><p className="font-semibold">Why it&apos;s here</p><p className="mt-1 text-foreground/80">{f.why}</p></div>
        <div>
          <p className="font-semibold">Before it works for real</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-foreground/80">{f.needs.map((n) => <li key={n}>{n}</li>)}</ul>
          <Link href="/roadmap" className="mt-2 inline-block font-medium text-primary underline-offset-4 hover:underline">See all planned features</Link>
        </div>
      </div>
    </details>
  );
}

/** Loading and error states shared by the preview screens. */
export function PreviewGate({ query, what, children }: {
  query: { isPending: boolean; isError: boolean; refetch: () => unknown }; what: string; children: React.ReactNode;
}) {
  if (query.isError) return <ErrorState what={what} onRetry={() => void query.refetch()} />;
  if (query.isPending) return <div role="status"><CardSkeleton rows={5} /><span className="sr-only">Loading</span></div>;
  return <>{children}</>;
}
