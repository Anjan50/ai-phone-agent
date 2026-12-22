"use client";

import { CheckCheck, CircleAlert, FlaskConical, MessageSquareText, Phone, RotateCcw, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BackendSignIn } from "@/components/app/backend-sign-in";
import { useBusiness } from "@/components/app/business-context";
import { PageHeader } from "@/components/app/page-header";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/app/states";
import { CallDetailSheet } from "@/components/calls/call-detail";
import { Button } from "@/components/ui/button";
import { useBackendCall, useFollowUps, useSetFollowUpDone } from "@/hooks/use-data";
import { SignInNeeded, type FollowUp } from "@/lib/backend";
import { cn } from "@/lib/utils";

const kinds = {
  urgent: { label: "Urgent", Icon: CircleAlert, tone: "bg-danger-soft text-danger-ink" },
  group: { label: "Group inquiry", Icon: Users, tone: "bg-brand-soft text-brand-ink" },
  message: { label: "Message", Icon: MessageSquareText, tone: "bg-muted text-foreground/80" },
} as const;

export default function FollowUpsScreen() {
  const { business } = useBusiness();
  const query = useFollowUps(business);
  const save = useSetFollowUpDone(business);
  const [showDone, setShowDone] = useState(false);
  const [callId, setCallId] = useState<string | null>(null);
  const call = useBackendCall(callId, business.timezone);

  const all = query.data ?? [];
  const open = all.filter((f) => !f.done);
  const list = showDone ? all.filter((f) => f.done) : open;
  const signIn = [query.error, call.error].some((e) => e instanceof SignInNeeded);

  const setDone = (item: FollowUp, done: boolean) =>
    save.mutate({ id: item.id, done }, {
      onSuccess: () => toast.success(done ? "Marked as done" : "Moved back to your list"),
      onError: (e) => {
        if (e instanceof SignInNeeded) return void query.refetch(); // which then asks for the password
        toast.error("That wasn't saved", { description: "Check your connection and try again." });
      },
    });

  return (
    <>
      <PageHeader
        title="Follow-ups" description="Messages callers left for you. The most urgent come first."
        actions={
          <div className="flex rounded-lg border bg-card p-0.5" role="group" aria-label="Show">
            {[false, true].map((d) => (
              <Button key={String(d)} size="sm" variant={showDone === d ? "secondary" : "ghost"} aria-pressed={showDone === d} onClick={() => setShowDone(d)}>
                {d ? "Done" : query.data ? `To do (${open.length})` : "To do"}
              </Button>
            ))}
          </div>
        }
      />
      {signIn ? <BackendSignIn />
        : query.isPending ? <div role="status"><CardSkeleton rows={5} /><span className="sr-only">Loading</span></div>
        : !query.data ? <ErrorState what="Your follow-ups" hint="The phone agent isn't answering this screen. Check that it's running, then try again." onRetry={() => void query.refetch()} />
        : list.length === 0 ? (
          <EmptyState
            icon={CheckCheck} title={showDone ? "Nothing marked as done yet" : "You're all caught up"}
            body={showDone ? "Items you finish stay here for 30 days." : "When a caller leaves a message or asks about a big group, it shows up here."}
          />
        ) : (
          <>
            {query.isError && <p role="status" className="mb-3 text-sm text-danger-ink">Can&apos;t reach the phone agent right now. This list may be out of date.</p>}
            <ul className="space-y-3">
              {list.map((f) => {
                const { label, Icon, tone } = kinds[f.kind];
                const saving = save.isPending && save.variables.id === f.id;
                return (
                  <li key={f.id} className="rounded-2xl border bg-card p-5 shadow-soft">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", tone)}><Icon className="size-3" aria-hidden /> {label}</span>
                      {f.test && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground/80"><FlaskConical className="size-3" aria-hidden /> Test call</span>}
                      <span className="text-xs text-muted-foreground">{f.when}</span>
                    </div>
                    <h2 className="mt-2 text-base font-semibold break-words">{f.title}</h2>
                    {f.detail !== f.title && <p className="mt-0.5 max-w-prose text-sm break-words text-muted-foreground">{f.detail}</p>}
                    <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
                      {[["From", f.who || "No name given"], ...f.facts].map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>)}
                    </dl>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <Button size="sm" variant={f.done ? "outline" : "default"} disabled={saving} onClick={() => setDone(f, !f.done)}>
                        {f.done ? <><RotateCcw aria-hidden /> Move back to your list</> : <><CheckCheck aria-hidden /> Mark as done</>}
                      </Button>
                      {f.phone ? (
                        <Button asChild size="sm" variant="outline"><a href={`tel:${f.phone}`}><Phone aria-hidden /> Call {f.phoneText}</a></Button>
                      ) : (
                        <span className="text-sm text-muted-foreground">Number: {f.phoneText || "not given"}</span>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setCallId(f.callId)}>{call.isLoading && callId === f.callId ? "Opening…" : "Read the call"}</Button>
                    </div>
                    {call.isError && callId === f.callId && <p role="alert" className="mt-2 text-sm text-danger-ink">The call didn&apos;t load. <button type="button" className="font-medium underline underline-offset-4" onClick={() => void call.refetch()}>Try again</button></p>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      <CallDetailSheet call={(callId && call.data) || null} type={business.type} onClose={() => setCallId(null)} />
    </>
  );
}
