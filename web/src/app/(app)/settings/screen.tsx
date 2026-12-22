"use client";

import { Plus, Trash2, TriangleAlert, Volume2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useBusiness } from "@/components/app/business-context";
import { PageHeader } from "@/components/app/page-header";
import { CardSkeleton, ErrorState } from "@/components/app/states";
import { Field, SettingsSection, ToggleRow } from "@/components/settings/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useSaveSettings, useSettings } from "@/hooks/use-data";
import { previewVoice } from "@/lib/api";
import { timezones, voices } from "@/lib/mock/settings";
import type { Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

const phoneOk = (v: string) => v.replace(/\D/g, "").length >= 10;

export default function SettingsPage() {
  const { business } = useBusiness();
  const query = useSettings(business.id);
  return (
    <>
      <PageHeader title="Settings" description="What the assistant knows about your business and how it handles your calls." />
      {query.isError ? (
        <ErrorState what="Your settings" onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <div role="status" className="space-y-4">
          <CardSkeleton rows={1} className="max-w-xl" />
          <CardSkeleton rows={5} />
          <span className="sr-only">Loading settings</span>
        </div>
      ) : (
        <SettingsForm key={business.id} saved={query.data} />
      )}
    </>
  );
}

function SettingsForm({ saved }: { saved: Settings }) {
  const [draft, setDraft] = useState(saved);
  const save = useSaveSettings();
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [tried, setTried] = useState<Record<string, boolean>>({});
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const dirty = (key: keyof Settings) => JSON.stringify(draft[key]) !== JSON.stringify(saved[key]);

  const { profile, hours, knowledge, voice, handling, disclosure } = draft;
  const errors = {
    name: profile.name.trim() ? null : "Enter your business name.",
    address: profile.address.trim() ? null : "Enter the address callers should be given.",
    phone: phoneOk(profile.phone) ? null : "Enter a 10-digit phone number.",
    hours: hours.some((h) => !h.closed && h.open >= h.close) ? "Closing time must be after opening time." : null,
    knowledge: knowledge.some((k) => !k.title.trim() || !k.detail.trim()) ? "Give every item a title and an answer, or remove it." : null,
    transfer: phoneOk(handling.transferNumber) ? null : "Enter the number to transfer callers to.",
    ring: handling.ringDelay >= 5 && handling.ringDelay <= 60 ? null : "Choose between 5 and 60 seconds.",
    max: handling.maxMinutes >= 2 && handling.maxMinutes <= 30 ? null : "Choose between 2 and 30 minutes.",
  };
  const show = (section: string, error: string | null) => (tried[section] ? error : null);

  const submit = (section: string, key: (keyof Settings)[], sectionErrors: (string | null)[]) => {
    setTried((t) => ({ ...t, [section]: true }));
    if (sectionErrors.some(Boolean)) return;
    save.mutate(draft, {
      onSuccess: () => toast.success("Changes saved"),
      onError: () => toast.error("Changes not saved", { description: "Check your connection and save again." }),
    });
    void key;
  };
  const sectionProps = (section: string, keys: (keyof Settings)[], sectionErrors: (string | null)[]) => ({
    onSave: () => submit(section, keys, sectionErrors),
    saving: save.isPending,
    dirty: keys.some(dirty),
    invalid: !!tried[section] && sectionErrors.some(Boolean),
  });

  const preview = async (id: string) => {
    setPreviewing(id);
    await previewVoice(id);
    setPreviewing((p) => (p === id ? null : p));
  };

  return (
    <Tabs defaultValue="profile" className="gap-5">
      <div className="-mx-4 overflow-x-auto overflow-y-hidden px-4 md:mx-0 md:px-0">
        <TabsList>
          <TabsTrigger value="profile">Business profile</TabsTrigger>
          <TabsTrigger value="knowledge">Knowledge</TabsTrigger>
          <TabsTrigger value="voice">Voice and language</TabsTrigger>
          <TabsTrigger value="handling">Call handling</TabsTrigger>
          <TabsTrigger value="recording">Recording and disclosure</TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="profile">
        <SettingsSection
          title="Business profile" description="The basics the assistant uses to greet callers and answer &ldquo;where are you?&rdquo; and &ldquo;when are you open?&rdquo;"
          {...sectionProps("profile", ["profile", "hours"], [errors.name, errors.address, errors.phone, errors.hours])}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Business name" error={show("profile", errors.name)}>
              {(p) => <Input {...p} value={profile.name} onChange={(e) => set("profile", { ...profile, name: e.target.value })} autoComplete="organization" />}
            </Field>
            <Field label="Type of business">
              {(p) => (
                <Select value={profile.type} onValueChange={(v) => set("profile", { ...profile, type: v as Settings["profile"]["type"] })}>
                  <SelectTrigger {...p} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="restaurant">Restaurant</SelectItem>
                    <SelectItem value="motel">Motel</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="Address" error={show("profile", errors.address)} className="sm:col-span-2">
              {(p) => <Input {...p} value={profile.address} onChange={(e) => set("profile", { ...profile, address: e.target.value })} autoComplete="street-address" />}
            </Field>
            <Field label="Business phone number" hint="The number your customers already call." error={show("profile", errors.phone)}>
              {(p) => <Input {...p} type="tel" value={profile.phone} onChange={(e) => set("profile", { ...profile, phone: e.target.value })} />}
            </Field>
            <Field label="Time zone">
              {(p) => (
                <Select value={profile.timezone} onValueChange={(v) => set("profile", { ...profile, timezone: v })}>
                  <SelectTrigger {...p} className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{timezones.map((z) => <SelectItem key={z} value={z}>{z.replace("America/", "").replace("_", " ")}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </Field>
          </div>

          <fieldset>
            <legend className="text-sm font-medium">Opening hours</legend>
            <div className="mt-2 divide-y rounded-xl border">
              {hours.map((h, i) => {
                const update = (patch: Partial<typeof h>) => set("hours", hours.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                const bad = tried.profile && !h.closed && h.open >= h.close;
                return (
                  <div key={h.day} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
                    <span className="w-24 text-sm font-medium">{h.day}</span>
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Switch size="sm" checked={!h.closed} onCheckedChange={(on) => update({ closed: !on })} aria-label={`Open on ${h.day}`} />
                      {h.closed ? "Closed" : "Open"}
                    </label>
                    {!h.closed && (
                      <span className="ml-auto flex items-center gap-2 text-sm">
                        <Input type="time" value={h.open} onChange={(e) => update({ open: e.target.value })} aria-label={`${h.day} opens at`} aria-invalid={bad || undefined} className="w-28" />
                        <span className="text-muted-foreground">to</span>
                        <Input type="time" value={h.close} onChange={(e) => update({ close: e.target.value })} aria-label={`${h.day} closes at`} aria-invalid={bad || undefined} className="w-28" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {show("profile", errors.hours) && <p className="mt-1.5 text-xs font-medium text-destructive">{errors.hours}</p>}
          </fieldset>
        </SettingsSection>
      </TabsContent>

      <TabsContent value="knowledge">
        <SettingsSection
          title="What the assistant knows"
          description={`Your ${profile.type === "motel" ? "room types" : "menu"}, common questions and house rules. The assistant only tells callers what is written here.`}
          {...sectionProps("knowledge", ["knowledge"], [errors.knowledge])}
        >
          {knowledge.length === 0 && (
            <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              Nothing here yet. Add the things callers ask most: {profile.type === "motel" ? "room types, check-in times, pets" : "menu highlights, allergies, parking"}.
            </p>
          )}
          <ul className="space-y-3">
            {knowledge.map((k, i) => {
              const update = (patch: Partial<typeof k>) => set("knowledge", knowledge.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              const bad = tried.knowledge && (!k.title.trim() || !k.detail.trim());
              return (
                <li key={k.id} className={cn("rounded-xl border p-3", bad && "border-destructive/60")}>
                  <div className="flex items-center gap-2">
                    <Input value={k.title} onChange={(e) => update({ title: e.target.value })} placeholder="Topic, like Parking" aria-label={`Topic ${i + 1}`} className="font-medium" />
                    <Button type="button" variant="ghost" size="icon" onClick={() => set("knowledge", knowledge.filter((_, j) => j !== i))}>
                      <Trash2 aria-hidden /><span className="sr-only">Remove {k.title || `topic ${i + 1}`}</span>
                    </Button>
                  </div>
                  <Textarea value={k.detail} onChange={(e) => update({ detail: e.target.value })} placeholder="What should the assistant say?" aria-label={`Answer for ${k.title || `topic ${i + 1}`}`} rows={2} className="mt-2" />
                </li>
              );
            })}
          </ul>
          {show("knowledge", errors.knowledge) && <p className="text-xs font-medium text-destructive">{errors.knowledge}</p>}
          <Button type="button" variant="outline" onClick={() => set("knowledge", [...knowledge, { id: `k-${knowledge.length}-${draft.knowledge.map((k) => k.id).join("").length}`, title: "", detail: "" }])}>
            <Plus aria-hidden /> Add a topic
          </Button>
        </SettingsSection>
      </TabsContent>

      <TabsContent value="voice">
        <SettingsSection title="Voice and language" description="How the assistant sounds, and which languages it speaks." {...sectionProps("voice", ["voice"], [])}>
          <fieldset>
            <legend className="text-sm font-medium">Voice</legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Voice">
              {voices.map((v) => {
                const chosen = voice.voiceId === v.id;
                return (
                  <div key={v.id} className={cn("rounded-xl border p-3.5 transition-colors", chosen && "border-primary bg-brand-soft/50")}>
                    <button
                      type="button" role="radio" aria-checked={chosen} onClick={() => set("voice", { ...voice, voiceId: v.id })}
                      className="block w-full rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <span className={cn("flex size-4 items-center justify-center rounded-full border-2", chosen ? "border-primary" : "border-input")} aria-hidden>
                          {chosen && <span className="size-2 rounded-full bg-primary" />}
                        </span>
                        {v.name}
                      </span>
                      <span className="mt-1 block text-sm text-muted-foreground">{v.note}</span>
                    </button>
                    <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => preview(v.id)} disabled={previewing !== null}>
                      <Volume2 aria-hidden /> {previewing === v.id ? "Playing…" : `Hear ${v.name}`}
                    </Button>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Voice samples are silent in this demo.</p>
          </fieldset>
          <Field label="Greet callers in" hint="The assistant switches on its own when a caller speaks the other language.">
            {(p) => (
              <Select value={voice.defaultLanguage} onValueChange={(v) => set("voice", { ...voice, defaultLanguage: v as "en" | "es" })}>
                <SelectTrigger {...p} className="w-full sm:w-64"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="es" disabled={!voice.spanish}>Spanish</SelectItem>
                </SelectContent>
              </Select>
            )}
          </Field>
          <ToggleRow
            label="Speak Spanish" description="Answer Spanish-speaking callers in Spanish. Bookings and summaries still reach you in English."
            checked={voice.spanish} onChange={(on) => set("voice", { ...voice, spanish: on, defaultLanguage: on ? voice.defaultLanguage : "en" })}
          />
        </SettingsSection>
      </TabsContent>

      <TabsContent value="handling">
        <SettingsSection title="Call handling" description="When the assistant picks up, and when it hands a caller to a person." {...sectionProps("handling", ["handling"], [errors.transfer, handling.mode === "staff-first" ? errors.ring : null, errors.max])}>
          <fieldset>
            <legend className="text-sm font-medium">Who answers first</legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Who answers first">
              {([
                ["staff-first", "Staff first", "Your phone rings as usual. If nobody picks up, the assistant does."],
                ["always-ai", "Always the assistant", "The assistant answers every call straight away."],
              ] as const).map(([value, label, body]) => {
                const chosen = handling.mode === value;
                return (
                  <button
                    key={value} type="button" role="radio" aria-checked={chosen} onClick={() => set("handling", { ...handling, mode: value })}
                    className={cn("rounded-xl border p-3.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", chosen && "border-primary bg-brand-soft/50")}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span className={cn("flex size-4 items-center justify-center rounded-full border-2", chosen ? "border-primary" : "border-input")} aria-hidden>
                        {chosen && <span className="size-2 rounded-full bg-primary" />}
                      </span>
                      {label}
                    </span>
                    <span className="mt-1 block text-sm text-muted-foreground">{body}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="grid gap-5 sm:grid-cols-3">
            {handling.mode === "staff-first" && (
              <Field label="Ring staff for" hint="Seconds before the assistant picks up." error={show("handling", errors.ring)}>
                {(p) => <Input {...p} type="number" min={5} max={60} value={handling.ringDelay} onChange={(e) => set("handling", { ...handling, ringDelay: Number(e.target.value) })} />}
              </Field>
            )}
            <Field label="Transfer callers to" hint="Used when a caller asks for a person." error={show("handling", errors.transfer)}>
              {(p) => <Input {...p} type="tel" value={handling.transferNumber} placeholder="+1 (520) 555-0100" onChange={(e) => set("handling", { ...handling, transferNumber: e.target.value })} />}
            </Field>
            <Field label="Longest call" hint="Minutes. Keeps costs predictable." error={show("handling", errors.max)}>
              {(p) => <Input {...p} type="number" min={2} max={30} value={handling.maxMinutes} onChange={(e) => set("handling", { ...handling, maxMinutes: Number(e.target.value) })} />}
            </Field>
          </div>
        </SettingsSection>
      </TabsContent>

      <TabsContent value="recording">
        <SettingsSection title="Recording and disclosure" description="What callers are told at the start of a call, and what is kept afterwards." {...sectionProps("recording", ["disclosure"], [])}>
          <ToggleRow
            label="Tell callers they're talking to an AI" description="The assistant says so in its greeting. We recommend leaving this on."
            checked={disclosure.aiDisclosure} onChange={(on) => set("disclosure", { ...disclosure, aiDisclosure: on })}
          />
          {!disclosure.aiDisclosure && (
            <p className="flex items-start gap-2 rounded-lg bg-pending-soft px-3 py-2.5 text-sm text-pending-ink" role="alert">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              Some places require telling callers when they are speaking with an AI. Check the rules where you operate before turning this off.
            </p>
          )}
          <ToggleRow
            label="Record calls" description="Keep a recording and transcript of each call so you can review it later."
            checked={disclosure.recordCalls} onChange={(on) => set("disclosure", { ...disclosure, recordCalls: on, recordingNotice: on ? disclosure.recordingNotice : false })}
          />
          <ToggleRow
            label="Say that the call may be recorded" description="Adds &ldquo;this call may be recorded&rdquo; to the greeting. Many states require this when you record."
            checked={disclosure.recordingNotice} disabled={!disclosure.recordCalls} onChange={(on) => set("disclosure", { ...disclosure, recordingNotice: on })}
          />
          {disclosure.recordCalls && !disclosure.recordingNotice && (
            <p className="flex items-start gap-2 rounded-lg bg-pending-soft px-3 py-2.5 text-sm text-pending-ink" role="alert">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              You are recording without telling callers. Many states require their consent.
            </p>
          )}
        </SettingsSection>
      </TabsContent>
    </Tabs>
  );
}
