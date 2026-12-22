"use client";

import { DemoButton } from "@/components/app/demo-button";
import { CalendarCheck, Inbox, Phone, PhoneMissed, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { BrandLockup } from "@/components/app/brand-mark";
import { LanguageBadge, OutcomeChip, StatusChip } from "@/components/app/chips";
import { LiveIndicator } from "@/components/app/live-indicator";
import { StatCard, StatCardSkeleton } from "@/components/app/stat-card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/app/states";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { AudioPlayer } from "@/components/calls/audio-player";
import { TranscriptBubble } from "@/components/calls/transcript";
import { FloorMap2D } from "@/components/floor/floor-map-2d";
import { TimeScrubber } from "@/components/floor/time-scrubber";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { nowMinutes } from "@/lib/clock";
import { viewPlan } from "@/lib/floor";
import { formatDuration } from "@/lib/format";
import { bookings } from "@/lib/mock/bookings";
import { floorPlans } from "@/lib/mock/floor-plans";

const plan = floorPlans[0];

function Section({ title, file, note, children }: { title: string; file: string; note: string; children: React.ReactNode }) {
  return (
    <section className="border-t py-10">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <code className="text-xs text-muted-foreground">{file}</code>
      </div>
      <p className="mb-5 max-w-2xl text-sm text-muted-foreground">{note}</p>
      {children}
    </section>
  );
}

const State = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <div>
    <p className="mb-2 text-xs font-medium text-muted-foreground">{name}</p>
    {children}
  </div>
);

const swatches = [
  ["Primary", "bg-primary"], ["Reserved", "bg-ok"], ["Pending", "bg-pending"], ["Missed or failed", "bg-danger"],
  ["Live", "bg-live"], ["Free", "bg-free"], ["Card", "bg-card border"], ["Muted", "bg-muted"],
] as const;

export default function Gallery() {
  const [at, setAt] = useState(20 * 60);
  const [selected, setSelected] = useState<string | null>("T8");
  const views = viewPlan(plan, bookings, [], at);

  return (
    <div className="mx-auto max-w-5xl px-5 pb-24">
      <header className="flex items-center justify-between py-6">
        <Link href="/" className="rounded-lg"><BrandLockup /></Link>
        <div className="flex items-center gap-2">
          <DemoButton variant="ghost">Open the demo</DemoButton>
          <ThemeToggle />
        </div>
      </header>
      <h1 className="font-display text-4xl">Component gallery</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">
        Every standard piece of the interface with its states, on sample data. Switch the theme in the corner to check both modes.
      </p>

      <div className="mt-10">
        <Section title="Colour and type" file="src/app/globals.css" note="One warm teal for actions. Status colours always mean the same thing and always come with a word or icon.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {swatches.map(([name, cls]) => (
              <div key={name} className="rounded-xl border bg-card p-2.5">
                <div className={`h-12 rounded-lg ${cls}`} />
                <p className="mt-2 text-xs font-medium">{name}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <p className="font-display text-3xl">Young Serif, for landing headings</p>
            <p className="text-3xl font-semibold tracking-tight">Geist, for everything else</p>
          </div>
        </Section>

        <Section title="Button" file="components/ui/button.tsx" note="Labels say what happens. One primary button per view.">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Save changes</Button>
            <Button variant="outline">Cancel</Button>
            <Button variant="secondary">Play a sample call</Button>
            <Button variant="ghost">Open the map</Button>
            <Button variant="destructive">Remove</Button>
            <Button disabled>Saving…</Button>
            <Button size="icon" variant="outline"><Plus aria-hidden /><span className="sr-only">Add</span></Button>
          </div>
        </Section>

        <Section title="Status chip and live indicator" file="components/app/chips.tsx, live-indicator.tsx" note="Call outcomes, table and room states, the caller's language, and the pulsing dot for anything happening now.">
          <div className="flex flex-wrap items-center gap-2">
            <OutcomeChip outcome="booked" /><OutcomeChip outcome="info" /><OutcomeChip outcome="transferred" /><OutcomeChip outcome="saved" /><OutcomeChip outcome="dropped" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusChip status="reserved" /><StatusChip status="pending" /><StatusChip status="live" /><StatusChip status="free" />
            <LanguageBadge language="en" /><LanguageBadge language="es" />
            <LiveIndicator className="ml-2" />
          </div>
        </Section>

        <Section title="Stat card" file="components/app/stat-card.tsx" note="Counts up once when it appears. The brand tone marks the number that matters most on the page.">
          <div className="grid gap-4 sm:grid-cols-3">
            <State name="Default"><StatCard label="Calls today" value={11} hint="1 happening now" icon={Phone} /></State>
            <State name="Brand"><StatCard label="Bookings today" value={4} hint="Taken over the phone" icon={CalendarCheck} tone="brand" /></State>
            <State name="Loading"><StatCardSkeleton /></State>
          </div>
          <div className="mt-4 max-w-xs">
            <State name="Formatted value"><StatCard label="Average call" value={96} format={formatDuration} hint="Minutes and seconds" icon={PhoneMissed} /></State>
          </div>
        </Section>

        <Section title="Loading, empty and error" file="components/app/states.tsx" note="Every screen has all three. Empty states say what will appear and offer the next step. Errors say what failed and how to retry.">
          <div className="grid gap-4 md:grid-cols-3">
            <State name="Loading"><CardSkeleton rows={3} /></State>
            <State name="Empty"><EmptyState icon={Inbox} title="No calls yet" body="Calls show up here as soon as your phone is forwarded." action={<Button size="sm">Set up call forwarding</Button>} /></State>
            <State name="Error"><ErrorState what="Your calls" onRetry={() => toast("Trying again")} /></State>
          </div>
        </Section>

        <Section title="Transcript bubble" file="components/calls/transcript.tsx" note="Caller on the left in grey, assistant on the right in teal. A line still being spoken shows a cursor.">
          <div className="max-w-md space-y-2.5 rounded-2xl border bg-card p-4">
            <TranscriptBubble role="caller" text="Hi, do you have a table for four tonight at eight?" />
            <TranscriptBubble role="ai" text="Let me check tonight at 8:00 PM for four." />
            <TranscriptBubble role="note" text="Checking Table 12" />
            <TranscriptBubble role="ai" text="Yes, I have a table by the" partial />
          </div>
        </Section>

        <Section title="Audio player" file="components/calls/audio-player.tsx" note="Waveform you can click or use arrow keys on. Playback is simulated until real recordings are connected.">
          <div className="max-w-md rounded-2xl border bg-card p-4"><AudioPlayer id="gallery" durationSec={96} /></div>
        </Section>

        <Section title="Floor map and time scrubber" file="components/floor/*" note="Built from a floorPlan JSON. This is the flat version, used on phones and when motion is reduced. The 3D version loads only on the Reservations page.">
          <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
            <div className="rounded-2xl border bg-card p-4">
              <FloorMap2D plan={plan} views={views} selectedId={selected} onSelect={setSelected} />
            </div>
            <div className="space-y-4">
              <div className="rounded-2xl border bg-card p-4">
                <TimeScrubber plan={plan} bookings={bookings} value={at} onChange={setAt} now={nowMinutes()} />
              </div>
              <p className="text-sm text-muted-foreground">Selected: {selected ? `Table ${selected.replace("T", "")}` : "nothing"}. Tables are buttons, so Tab and Enter work.</p>
            </div>
          </div>
        </Section>

        <Section title="Form controls" file="components/ui/input.tsx, select.tsx, switch.tsx" note="Labels sit above fields. Errors appear under the field in plain words, and only after you try to save.">
          <div className="grid max-w-2xl gap-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="g1" className="text-sm font-medium">Business name</label>
              <Input id="g1" defaultValue="Casa Verde" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="g2" className="text-sm font-medium">Business phone number</label>
              <Input id="g2" defaultValue="555" aria-invalid aria-describedby="g2e" />
              <p id="g2e" className="text-xs font-medium text-destructive">Enter a 10-digit phone number.</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="g3" className="text-sm font-medium">Greet callers in</label>
              <Select defaultValue="en">
                <SelectTrigger id="g3" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="en">English</SelectItem><SelectItem value="es">Spanish</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="g4" className="text-sm font-medium">Disabled</label>
              <Input id="g4" disabled defaultValue="Not editable" />
            </div>
            <label className="flex items-center gap-3 text-sm font-medium"><Switch defaultChecked /> Tell callers they&apos;re talking to an AI</label>
            <label className="flex items-center gap-3 text-sm font-medium text-muted-foreground"><Switch disabled /> Unavailable option</label>
          </div>
        </Section>

        <Section title="Tabs and table" file="components/ui/tabs.tsx, table.tsx" note="Tables keep numbers right-aligned and rows clickable. Column headers sort on the call log.">
          <Tabs defaultValue="a">
            <TabsList><TabsTrigger value="a">Today</TabsTrigger><TabsTrigger value="b">This week</TabsTrigger></TabsList>
            <TabsContent value="a">
              <div className="rounded-2xl border bg-card">
                <Table>
                  <TableHeader><TableRow><TableHead>Caller</TableHead><TableHead>Outcome</TableHead><TableHead className="text-right">Length</TableHead></TableRow></TableHeader>
                  <TableBody>
                    <TableRow><TableCell className="font-medium tabular-nums">+1 (520) 555-0142</TableCell><TableCell><OutcomeChip outcome="booked" /></TableCell><TableCell className="text-right tabular-nums">1:36</TableCell></TableRow>
                    <TableRow><TableCell className="font-medium tabular-nums">+1 (520) 555-0163</TableCell><TableCell><OutcomeChip outcome="saved" /></TableCell><TableCell className="text-right tabular-nums">0:48</TableCell></TableRow>
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
            <TabsContent value="b"><EmptyState icon={Inbox} title="Nothing this week yet" body="Earlier calls appear here." /></TabsContent>
          </Tabs>
        </Section>

        <Section title="Dialog, side sheet, tooltip and toast" file="components/ui/dialog.tsx, sheet.tsx, tooltip.tsx, sonner.tsx" note="Sheets hold detail without leaving the page. Dialogs are for decisions. Toasts confirm what just happened, in the same words as the button.">
          <div className="flex flex-wrap gap-3">
            <Dialog>
              <DialogTrigger asChild><Button variant="outline">Open dialog</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Turn off AI disclosure?</DialogTitle><DialogDescription>Callers will no longer be told they are speaking with an AI. Some places require it.</DialogDescription></DialogHeader>
                <DialogFooter><Button variant="outline">Keep it on</Button><Button variant="destructive">Turn off</Button></DialogFooter>
              </DialogContent>
            </Dialog>
            <Sheet>
              <SheetTrigger asChild><Button variant="outline">Open side sheet</Button></SheetTrigger>
              <SheetContent>
                <SheetHeader><SheetTitle>Table 8</SheetTitle><SheetDescription>Noor Rahman, party of 4, 7:00 PM</SheetDescription></SheetHeader>
                <div className="px-4 text-sm text-muted-foreground">Booking details, the call that made it, and its recording live here.</div>
              </SheetContent>
            </Sheet>
            <Tooltip><TooltipTrigger asChild><Button variant="outline">Hover for tooltip</Button></TooltipTrigger><TooltipContent>Table 8, seats 4, reserved</TooltipContent></Tooltip>
            <Button variant="outline" onClick={() => toast.success("Table 12 booked for 8:00 PM, party of 4", { description: "For Maya Thompson, booked by the assistant just now." })}>Show booking toast</Button>
            <Button variant="outline" onClick={() => toast.success("Changes saved")}>Show save toast</Button>
            <Button variant="outline" onClick={() => toast.error("Changes not saved", { description: "Check your connection and save again." })}>Show error toast</Button>
          </div>
        </Section>
      </div>
    </div>
  );
}
