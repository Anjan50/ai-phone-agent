"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Phone, PhoneCall, PhoneOff, Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, ErrorState } from "@/components/app/states";
import { TranscriptBubble } from "@/components/calls/transcript";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { endTest, fetchTest, reason, sayInTest, startTest } from "@/lib/backend";
import { suggestions } from "./suggestions";

/** A whole call with the owner's own assistant, typed instead of spoken. */
export function RealTest() {
  const { business } = useBusiness();
  const client = useQueryClient();
  const [callId, setCallId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [text, setText] = useState("");
  /** What was just typed, shown until the call's own transcript has it. */
  const [sent, setSent] = useState<{ text: string; after: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);

  const query = useQuery({
    queryKey: ["test", callId], queryFn: () => fetchTest(callId!), enabled: callId !== null, retry: 2,
    refetchInterval: (q) => (q.state.data?.over || q.state.error ? false : 600),
  });
  const call = query.data;
  const lines = call?.lines ?? [];
  const pending = sent && lines.filter((l) => l.role === "caller").length <= sent.after ? sent.text : null;
  const waiting = !call?.over && (pending !== null || lines.at(-1)?.role === "caller");

  // Hang up when the owner leaves this screen or starts again.
  useEffect(() => {
    if (!callId) return;
    return () => {
      endTest(callId).catch(() => {}); // already over, or the connection is gone and the call ends by itself
      client.removeQueries({ queryKey: ["test", callId] });
    };
  }, [callId, client]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" }); // no return: newer browsers give back a promise, which React would call
  }, [lines.length, pending]);

  const start = async () => {
    setStarting(true);
    setSent(null);
    try {
      setCallId(await startTest(business));
    } catch (e) {
      toast.error("The test call didn't start", { description: reason(e) });
    }
    setStarting(false);
  };
  const say = async (words: string) => {
    if (!callId || !words.trim()) return;
    setSent({ text: words.trim(), after: lines.filter((l) => l.role === "caller").length });
    setText("");
    input.current?.focus();
    try {
      await sayInTest(callId, words.trim());
    } catch (e) {
      setSent(null);
      setText(words);
      toast.error("Not sent", { description: reason(e) });
    }
  };

  return (
    <>
      <PageHeader title="Test your assistant" description="Play a caller and see what it says, before any real caller does." />
      {query.isError ? (
        <ErrorState what="Your test call" onRetry={() => void query.refetch()} />
      ) : !callId ? (
        <EmptyState
          icon={PhoneCall} title="Start a test call" body={`You type what a caller would say. The assistant uses your own hours, topics, ${business.type === "motel" ? "rooms" : "tables"} and offers.`}
          action={<Button onClick={start} disabled={starting}>{starting ? "Starting…" : "Start a test call"}</Button>}
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
          <section className="flex h-[min(38rem,75dvh)] flex-col rounded-2xl border bg-card shadow-soft" aria-label="Test conversation">
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5" aria-live="polite" tabIndex={0}>
              {lines.map((l, i) => <TranscriptBubble key={i} role={l.role} text={l.text} />)}
              {pending && <TranscriptBubble role="caller" text={pending} />}
              {(waiting || !lines.length) && !call?.over && <p className="text-right text-sm text-muted-foreground">The assistant is thinking…</p>}
              {call?.over && (
                <p className="text-center text-sm text-muted-foreground">
                  {call.failed ? "The assistant had a technical problem, so the call ended." : "The call has ended."}{" "}
                  <Link href="/calls" className="font-medium text-primary underline-offset-4 hover:underline">See it in Calls</Link>
                </p>
              )}
              <div ref={end} />
            </div>
            <div className="border-t p-4">
              {call?.over ? (
                <Button onClick={start} disabled={starting} className="w-full"><Phone aria-hidden /> {starting ? "Starting…" : "Start another call"}</Button>
              ) : (
                <>
                  <div className="mb-3 flex flex-wrap gap-2">
                    {suggestions[business.type].map((s) => <Button key={s} size="sm" variant="outline" className="rounded-full" onClick={() => void say(s)}>{s}</Button>)}
                  </div>
                  <form onSubmit={(e) => { e.preventDefault(); void say(text); }} className="flex gap-2">
                    <Input ref={input} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Say something, like “I'd like to book”" aria-label="What the caller says" />
                    <Button type="submit" disabled={!text.trim()}><Send aria-hidden /> Say it</Button>
                    <Button type="button" variant="outline" onClick={() => void endTest(callId).then(() => query.refetch(), (e) => toast.error("The call didn't end", { description: reason(e) }))}><PhoneOff aria-hidden /> Hang up</Button>
                  </form>
                </>
              )}
            </div>
          </section>
          <aside className="space-y-4">
            {call?.practice && (
              <div className="rounded-2xl border border-pending/40 bg-pending-soft/60 p-5 text-sm">
                <h2 className="font-semibold">Practice mode is on</h2>
                <p className="mt-1">A simple stand-in is answering. It matches words, so it misses things the real AI would understand. Your topics, hours and booking rules are the real ones.</p>
              </div>
            )}
            <div className="rounded-2xl border bg-card p-5 text-sm shadow-soft">
              <h2 className="font-semibold">Bookings here are saved</h2>
              <p className="mt-1 text-muted-foreground">A booking or order you make takes up real space, marked as a test. Cancel it afterwards in <Link href="/reservations" className="font-medium text-primary underline-offset-4 hover:underline">Reservations</Link>. No texts are sent.</p>
            </div>
            <div className="rounded-2xl border bg-card p-5 text-sm shadow-soft">
              <h2 className="font-semibold">Got a wrong answer?</h2>
              <p className="mt-1 text-muted-foreground">It only knows what is in your topics. <Link href="/settings#knowledge" className="font-medium text-primary underline-offset-4 hover:underline">Change them in Settings</Link>, then start another call.</p>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
