"use client";

import { PhoneCall } from "lucide-react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useBusiness } from "@/components/app/business-context";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/states";
import { CallCard } from "@/components/calls/call-card";
import { LiveTranscriptSheet } from "@/components/calls/live-transcript";
import { Button } from "@/components/ui/button";
import { useLiveCalls } from "@/hooks/use-live";
import { plural } from "@/lib/format";

export default function LivePage() {
  const { business } = useBusiness();
  const calls = useLiveCalls();
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        title="Live calls"
        description={calls.length ? `${plural(calls.length, "call")} in progress. Open one to read along.` : "Calls appear here the moment the assistant picks up."}
      />
      <div aria-live="polite" className="sr-only">{calls.length ? `${plural(calls.length, "call")} in progress` : "No calls in progress"}</div>
      {calls.length === 0 ? (
        business.isNew ? (
          <EmptyState
            icon={PhoneCall} title="Your phone isn't connected yet"
            body="Forward your business number and the assistant starts answering the calls your staff can't get to."
            action={<Button asChild><Link href="/settings">Set up call forwarding</Link></Button>}
          />
        ) : (
          <EmptyState
            icon={PhoneCall} title="No calls right now"
            body="The assistant is ready. When someone rings, the call shows up here and you can read along."
          />
        )
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {calls.map((c) => (
              <motion.li
                key={c.id} layout
                initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.2 }}
              >
                <CallCard call={c} type={business.type} onOpen={() => setOpenId(c.id)} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <LiveTranscriptSheet callId={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
