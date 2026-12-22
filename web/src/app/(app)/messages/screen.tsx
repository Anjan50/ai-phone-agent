"use client";

import { ArrowLeft, MessagesSquare, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { PageHeader } from "@/components/app/page-header";
import { PreviewGate, PreviewNotice } from "@/components/app/preview-notice";
import { EmptyState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { usePreview } from "@/hooks/use-data";
import { nowMinutes } from "@/lib/clock";
import { formatCallTime, isoAt } from "@/lib/format";
import type { Thread } from "@/lib/preview-types";
import { cn } from "@/lib/utils";

const names = { guest: "Guest", assistant: "Assistant", staff: "You" };

export default function MessagesScreen() {
  const { business } = useBusiness();
  const query = usePreview(business.id);
  const [openId, setOpenId] = useState<string | null>(null);
  const threads = [...(query.data?.threads ?? [])].sort((a, b) => Number(b.needsReply) - Number(a.needsReply) || last(b).at.localeCompare(last(a).at));
  // On a wide screen the first conversation is open from the start; on a phone the list comes first.
  const open = threads.find((t) => t.id === openId) ?? threads[0];

  const send = (id: string, text: string) => {
    query.update((d) => ({
      ...d,
      threads: d.threads.map((t) => (t.id === id ? { ...t, needsReply: false, messages: [...t.messages, { id: `m${t.messages.length + 1}`, from: "staff", text, at: isoAt(0, nowMinutes()) }] } : t)),
    }));
    toast("Added to the sample conversation", { description: "No text was sent. Texting isn't connected yet." });
  };

  return (
    <>
      <PageHeader title="Messages" description="Texts with guests who called or booked. The assistant answers the simple ones." />
      <PreviewNotice id="messages" />
      <PreviewGate query={query} what="Your messages">
        {!open ? (
          <EmptyState icon={MessagesSquare} title="No messages yet" body="After a booking, the guest gets a confirmation text. Their replies show up here." />
        ) : (
          <div className="grid overflow-hidden rounded-2xl border bg-card shadow-soft md:h-[34rem] md:grid-cols-[18rem_1fr]">
            <ul className={cn("divide-y overflow-y-auto md:block md:border-r", openId && "hidden")} aria-label="Conversations">
              {threads.map((t) => (
                <li key={t.id}>
                  <button
                    type="button" onClick={() => setOpenId(t.id)} aria-current={t.id === open.id ? "true" : undefined}
                    className={cn("block w-full px-4 py-3 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset", t.id === open.id && "md:bg-brand-soft/60")}
                  >
                    <span className="flex items-center justify-between gap-2 text-sm font-medium">
                      {t.guest}
                      {t.needsReply && <span className="rounded-full bg-pending-soft px-2 py-0.5 text-[11px] text-pending-ink">Needs you</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">{last(t).text}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Conversation key={open.id} thread={open} onBack={() => setOpenId(null)} onSend={(text) => send(open.id, text)} className={openId ? undefined : "hidden md:flex"} />
          </div>
        )}
      </PreviewGate>
    </>
  );
}

const last = (t: Thread) => t.messages[t.messages.length - 1];

function Conversation({ thread, onBack, onSend, className }: { thread: Thread; onBack: () => void; onSend: (text: string) => void; className?: string }) {
  const [text, setText] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
  };
  return (
    <section className={cn("flex min-h-[26rem] flex-col md:min-h-0", className)} aria-label={`Conversation with ${thread.guest}`}>
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={onBack}><ArrowLeft aria-hidden /><span className="sr-only">Back to all conversations</span></Button>
        <div><h2 className="text-sm font-semibold">{thread.guest}</h2><p className="text-xs text-muted-foreground tabular-nums">{thread.phone}</p></div>
      </header>
      <ol className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        {thread.messages.map((m) => (
          <li key={m.id} className={cn("max-w-[80%]", m.from === "guest" ? "self-start" : "self-end")}>
            <p className={cn("rounded-2xl px-3.5 py-2 text-sm leading-relaxed", m.from === "guest" ? "rounded-bl-md bg-muted" : m.from === "assistant" ? "rounded-br-md bg-brand-soft" : "rounded-br-md bg-primary text-primary-foreground")}>{m.text}</p>
            <p className={cn("mt-1 text-xs text-muted-foreground", m.from !== "guest" && "text-right")}>{names[m.from]}, {formatCallTime(m.at)}</p>
          </li>
        ))}
      </ol>
      <form onSubmit={submit} className="flex items-end gap-2 border-t p-3">
        <Textarea
          rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a reply" aria-label={`Reply to ${thread.guest}`} className="min-h-9 resize-none"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
        />
        <Button type="submit" disabled={!text.trim()}><Send aria-hidden /> Send</Button>
      </form>
    </section>
  );
}
