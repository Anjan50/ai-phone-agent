import { Bot, Phone, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";

/** One line of a conversation. The caller sits on the left, the assistant on the right. */
export function TranscriptBubble({ role, text, partial, time }: {
  role: "caller" | "ai" | "note"; text: string; partial?: boolean; time?: string;
}) {
  if (role === "note") {
    return (
      <div className="flex justify-center">
        <p className="inline-flex max-w-[85%] items-start gap-1.5 rounded-lg bg-pending-soft px-3 py-1.5 text-xs text-pending-ink">
          <StickyNote className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span><span className="font-semibold">You told the assistant:</span> {text}</span>
        </p>
      </div>
    );
  }
  const ai = role === "ai";
  return (
    <div className={cn("flex items-end gap-2", ai && "flex-row-reverse")}>
      <span
        className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", ai ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}
        aria-hidden
      >
        {ai ? <Bot className="size-3.5" /> : <Phone className="size-3" />}
      </span>
      <div className={cn("max-w-[80%]", ai && "text-right")}>
        <p className="mb-0.5 text-[11px] text-muted-foreground">
          {ai ? "Assistant" : "Caller"}
          {time && <span className="tabular-nums"> at {time}</span>}
        </p>
        <p
          className={cn(
            "inline-block rounded-2xl px-3.5 py-2 text-left text-sm leading-relaxed",
            ai ? "rounded-br-md bg-brand-soft text-foreground" : "rounded-bl-md bg-muted text-foreground",
            partial && "caret",
          )}
        >
          {text}
        </p>
      </div>
    </div>
  );
}
