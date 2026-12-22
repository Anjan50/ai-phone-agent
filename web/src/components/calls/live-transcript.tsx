"use client";

import { ArrowDown, Headset, Send } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { LanguageBadge } from "@/components/app/chips";
import { LiveIndicator } from "@/components/app/live-indicator";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useLiveCalls, useLiveTranscript } from "@/hooks/use-live";
import { reason, sendAssist, takeOver } from "@/lib/backend";
import { liveStore } from "@/lib/live/store";
import type { LiveCall } from "@/lib/live/types";
import { LiveDuration } from "./call-card";
import { TranscriptBubble } from "./transcript";

/** The slide-over that shows a call as it happens. */
export function LiveTranscriptSheet({ callId, onClose }: { callId: string | null; onClose: () => void }) {
  const calls = useLiveCalls();
  const active = calls.find((c) => c.id === callId);
  // Keep showing the caller after the call ends, until the sheet is closed.
  const [seen, setSeen] = useState<LiveCall | null>(null);
  if (active && seen?.id !== active.id) setSeen(active);
  const call = active ?? (seen?.id === callId ? seen : null);

  return (
    <Sheet open={callId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        {call && <Body call={call} ended={!active} />}
      </SheetContent>
    </Sheet>
  );
}

function Body({ call, ended }: { call: LiveCall; ended: boolean }) {
  const { business } = useBusiness();
  const lines = useLiveTranscript(call.id);
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [behind, setBehind] = useState(false);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const finished = lines.filter((l) => !l.partial);
  const lastFinished = finished[finished.length - 1];

  const toLatest = useCallback((smooth = true) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    pinned.current = true;
    setBehind(false);
  }, []);

  // Follow the conversation unless the reader has scrolled up to re-read something.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (pinned.current) el.scrollTop = el.scrollHeight;
    else setBehind(true);
  }, [lines]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    pinned.current = atEnd;
    if (atEnd) setBehind(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = note.trim();
    if (!text) return;
    setSending(true);
    try {
      if (business.demo) liveStore.addNote(call.id, text);
      else await sendAssist(call.id, text); // the note comes back as part of the transcript
      setNote("");
      toast.success("Sent to the assistant", { description: "It will use this from the caller's next sentence." });
    } catch (e) {
      toast.error("Not sent", { description: reason(e) });
    }
    setSending(false);
  };

  return (
    <>
      <SheetHeader className="border-b px-5 py-4">
        <div className="flex items-center gap-2 pr-8">
          {ended ? <span className="text-xs font-medium text-muted-foreground">Call ended</span> : <LiveIndicator label="Live call" />}
          <LanguageBadge language={call.language} />
          {!ended && <span className="ml-auto text-sm font-medium"><LiveDuration since={call.startedAt} /></span>}
        </div>
        <SheetTitle className="text-lg tabular-nums">{call.caller}</SheetTitle>
        <SheetDescription>
          {ended ? "This call has finished. The full recording and summary are in your call log." : "You're reading along as the assistant talks with this caller."}
        </SheetDescription>
        {!ended && <TakeOver callId={call.id} demo={!!business.demo} />}
      </SheetHeader>

      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={onScroll} className="h-full space-y-4 overflow-y-auto px-5 py-5" tabIndex={0} aria-label="Conversation">
          {lines.length === 0 && <p className="text-sm text-muted-foreground">Connecting to the call…</p>}
          {lines.map((l) => <TranscriptBubble key={l.id} role={l.role} text={l.text} partial={l.partial} />)}
          {ended && (
            <p className="pt-2 text-center text-xs text-muted-foreground">
              Call ended. <Link href="/calls" className="font-medium text-primary underline-offset-4 hover:underline">Open the call log</Link>
            </p>
          )}
        </div>
        {behind && (
          <Button size="sm" className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-lift" onClick={() => toLatest()}>
            <ArrowDown aria-hidden /> Jump to latest
          </Button>
        )}
        {/* Screen readers hear each finished line once, not every word. */}
        <p className="sr-only" aria-live="polite">
          {lastFinished ? `${lastFinished.role === "ai" ? "Assistant" : lastFinished.role === "caller" ? "Caller" : "You"}: ${lastFinished.text}` : ""}
        </p>
      </div>

      <form onSubmit={submit} className="border-t bg-card px-5 py-4">
        <label htmlFor="assist" className="text-sm font-medium">Help the assistant</label>
        <p id="assist-help" className="mt-0.5 text-xs text-muted-foreground">
          Type a fact it should know right now, like &ldquo;We&apos;re out of the fish tonight.&rdquo; The caller won&apos;t hear you.
        </p>
        <div className="mt-2 flex items-end gap-2">
          <Textarea
            id="assist" aria-describedby="assist-help" rows={2} value={note} disabled={ended} maxLength={240}
            onChange={(e) => setNote(e.target.value)} placeholder={ended ? "The call has ended" : "Type a fact for the assistant"}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
            className="min-h-0 resize-none"
          />
          <Button type="submit" disabled={ended || sending || !note.trim()}>
            <Send aria-hidden /> {sending ? "Sending…" : "Send"}
          </Button>
        </div>
      </form>
    </>
  );
}

/** Hands the caller to the staff phone. In the demo it only explains itself. */
function TakeOver({ callId, demo }: { callId: string; demo: boolean }) {
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const go = async () => {
    setAsking(true);
    try {
      if (!demo) await takeOver(callId);
      setOpen(false);
      if (demo) toast("This is the demo, so the sample call carries on");
      else toast.success("Your staff phone will ring in a moment");
    } catch (e) {
      toast.error("The call wasn't handed over", { description: reason(e) });
    }
    setAsking(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" size="sm" className="mt-2 self-start"><Headset aria-hidden /> Take over this call</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Take over this call</DialogTitle>
          <DialogDescription>Here is what happens next:</DialogDescription>
        </DialogHeader>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
          <li>The assistant tells the caller it is getting someone who can help.</li>
          <li>Your staff phone rings.</li>
          <li>Pick up and press any key to talk. The assistant leaves the call.</li>
          <li>If nobody picks up, the assistant comes back and takes a message.</li>
        </ol>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Not now</Button></DialogClose>
          <Button onClick={go} disabled={asking}>{asking ? "Handing over…" : "Take over"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
