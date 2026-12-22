"use client";

import { BookOpen, CircleHelp, Phone, Send } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useBusiness } from "@/components/app/business-context";
import { PageHeader } from "@/components/app/page-header";
import { PreviewGate, PreviewNotice } from "@/components/app/preview-notice";
import { TranscriptBubble } from "@/components/calls/transcript";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSettings } from "@/hooks/use-data";
import type { Settings } from "@/lib/types";

interface Turn { question: string; answer: string; topic: string | null }

const skip = new Set(["the", "and", "you", "your", "are", "can", "have", "what", "where", "when", "there", "for", "with", "any", "our", "how", "does", "will"]);
const stems = (s: string) => (s.toLowerCase().match(/[\p{L}]{3,}/gu) ?? []).filter((w) => !skip.has(w)).map((w) => w.slice(0, 4));

/** Stand-in for the real assistant: finds the topic that shares the most words with the question. */
function answer(question: string, settings: Settings): Omit<Turn, "question"> {
  const asked = new Set(stems(question));
  let best: { score: number; topic: Settings["knowledge"][number] } | null = null;
  for (const topic of settings.knowledge) {
    const score = stems(topic.title).filter((w) => asked.has(w)).length * 3 + stems(topic.detail).filter((w) => asked.has(w)).length;
    if (score > (best?.score ?? 0)) best = { score, topic };
  }
  return best
    ? { answer: best.topic.detail, topic: best.topic.title }
    : { answer: "I don't have that information. I can take a message or put you through to someone who knows.", topic: null };
}

const suggestions = {
  restaurant: ["Where can we park?", "Can I bring my dogs?", "Is anything safe for allergies?", "Do you have live music?"],
  motel: ["What time is check-in?", "Do you allow pets?", "Is breakfast included?", "Do you have a gym?"],
};

export default function TestCallScreen() {
  const { business } = useBusiness();
  const query = useSettings(business.id);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const ask = (question: string) => {
    if (!query.data || !question.trim()) return;
    const reply = answer(question, query.data);
    setTurns((t) => [...t, { question: question.trim(), ...reply }]);
    setText("");
    input.current?.focus();
  };

  return (
    <>
      <PageHeader title="Test your assistant" description="Ask what your callers ask, before any real caller does." />
      <PreviewNotice id="test-call" />
      <PreviewGate query={query} what="Your assistant">
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
          <section className="flex min-h-[30rem] flex-col rounded-2xl border bg-card shadow-soft" aria-label="Test conversation">
            <div className="flex-1 space-y-5 px-5 py-5" aria-live="polite">
              <TranscriptBubble role="ai" text={`Thanks for calling ${business.name}. I'm the AI assistant. How can I help?`} />
              {turns.map((t, i) => (
                <div key={i} className="space-y-4">
                  <TranscriptBubble role="caller" text={t.question} />
                  <div>
                    <TranscriptBubble role="ai" text={t.answer} />
                    <p className="mt-1.5 flex items-center justify-end gap-1.5 pr-10 text-xs text-muted-foreground">
                      {t.topic ? <><BookOpen className="size-3.5" aria-hidden /> From your topic &ldquo;{t.topic}&rdquo;</> : <><CircleHelp className="size-3.5" aria-hidden /> Not in your topics. <Link href="/settings" className="font-medium text-primary underline-offset-4 hover:underline">Add it in Settings</Link></>}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t p-4">
              <div className="mb-3 flex flex-wrap gap-2">
                {suggestions[business.type].map((s) => <Button key={s} size="sm" variant="outline" className="rounded-full" onClick={() => ask(s)}>{s}</Button>)}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex gap-2">
                <Input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask a question" aria-label="Ask a question" />
                <Button type="submit" disabled={!text.trim()}><Send aria-hidden /> Ask</Button>
              </form>
            </div>
          </section>
          <aside className="space-y-4">
            <div className="rounded-2xl border bg-card p-5 shadow-soft">
              <h2 className="text-sm font-semibold">How this preview answers</h2>
              <p className="mt-1 text-sm text-muted-foreground">It matches your words to the topics in Settings and reads back what you wrote there. The real assistant will understand full sentences and answer in its own words.</p>
            </div>
            <div className="rounded-2xl border bg-card p-5 shadow-soft">
              <h2 className="text-sm font-semibold">Hear it on your phone</h2>
              <p className="mt-1 text-sm text-muted-foreground">The assistant will ring you so you can hear its voice.</p>
              <Button variant="outline" className="mt-3 w-full" disabled><Phone aria-hidden /> Ring my phone</Button>
              <p className="mt-2 text-xs text-muted-foreground">Available once a phone line is connected.</p>
            </div>
          </aside>
        </div>
      </PreviewGate>
    </>
  );
}
