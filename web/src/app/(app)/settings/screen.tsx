"use client";

import { Plus, Trash2, TriangleAlert } from "lucide-react";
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
import { reason } from "@/lib/backend";
import { spotWord } from "@/lib/format";
import type { Business, Period, Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

const phoneOk = (v: string) => v.replace(/\D/g, "").length >= 10;
const timezones = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"];
const tabs = ["profile", "knowledge", "spots", "menu", "voice", "handling", "recording"];
const keepChoices = [[0, "Until you delete them"], [30, "30 days"], [90, "90 days"], [180, "6 months"], [365, "1 year"]] as const;
const twice = (names: string[]) => new Set(names.map((n) => n.trim().toLowerCase())).size < names.length;
/** "12" -> "13", "A9" -> "A10", for adding the next table. */
const following = (name: string) => name.replace(/\d+$/, (n) => String(Number(n) + 1));

export default function SettingsPage() {
  const { business } = useBusiness();
  const query = useSettings(business);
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
        <SettingsForm key={business.id} business={business} saved={query.data} />
      )}
    </>
  );
}

const badPeriod = (p: Period) => !p.open || !p.close || (p.open === p.close && p.open !== "00:00");

function SettingsForm({ business, saved }: { business: Business; saved: Settings }) {
  const [draft, setDraft] = useState(saved);
  const save = useSaveSettings(business);
  const [tab, setTab] = useState(() => { const asked = window.location.hash.slice(1); return tabs.includes(asked) ? asked : "profile"; });
  const [tried, setTried] = useState<Record<string, boolean>>({});
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const dirty = (key: keyof Settings) => JSON.stringify(draft[key]) !== JSON.stringify(saved[key]);

  const { profile, hours, knowledge, voice, voices, handling, disclosure, spots, menu } = draft;
  const motel = profile.type === "motel";
  const word = spotWord(profile.type).toLowerCase();
  const errors = {
    name: profile.name.trim() ? null : "Enter your business name.",
    address: profile.address.trim() ? null : "Enter the address callers should be given.",
    phone: phoneOk(profile.phone) ? null : "Enter a 10-digit phone number.",
    hours: hours.some((h) => !h.closed && [h, ...(h.more ?? [])].some(badPeriod)) ? "Opening and closing time can't be the same. For all day, use midnight for both." : null,
    knowledge: knowledge.some((k) => !k.title.trim() || !k.detail.trim()) ? "Give every item a title and an answer, or remove it." : null,
    transfer: phoneOk(handling.transferNumber) || (!handling.transferNumber.trim() && handling.mode === "always-ai") ? null : "Enter the number to transfer callers to.",
    notify: !handling.notifyNumber.trim() || phoneOk(handling.notifyNumber) ? null : "Enter a 10-digit phone number, or leave it empty.",
    spots: spots.some((s) => !s.name.trim() || !(s.seats >= 1 && s.seats <= 50)) ? `Give every ${word} a name and between 1 and 50 ${motel ? "guests" : "seats"}.` : twice(spots.map((s) => s.name)) ? `Two ${word}s have the same name.` : null,
    menu: menu.some((m) => !m.name.trim() || !(m.price >= 0 && m.price <= 1000)) ? "Give every dish a name and a price up to $1,000." : twice(menu.map((m) => m.name)) ? "Two dishes have the same name." : null,
    ring: handling.ringDelay >= 5 && handling.ringDelay <= 60 ? null : "Choose between 5 and 60 seconds.",
    max: handling.maxMinutes >= 2 && handling.maxMinutes <= 30 ? null : "Choose between 2 and 30 minutes.",
  };
  const show = (section: string, error: string | null) => (tried[section] ? error : null);

  const submit = (section: string, key: (keyof Settings)[], sectionErrors: (string | null)[]) => {
    setTried((t) => ({ ...t, [section]: true }));
    if (sectionErrors.some(Boolean)) return;
    const patch = Object.fromEntries(key.map((k) => [k, draft[k]]));
    save.mutate(patch, {
      onSuccess: (now) => {
        setDraft((d) => ({ ...d, ...Object.fromEntries(key.map((k) => [k, now[k]])) }));
        toast.success("Changes saved", { description: business.demo ? undefined : "The assistant uses them from the next call." });
      },
      onError: (e) => toast.error("Changes not saved", { description: reason(e) }),
    });
  };
  const sectionProps = (section: string, keys: (keyof Settings)[], sectionErrors: (string | null)[]) => ({
    onSave: () => submit(section, keys, sectionErrors),
    saving: save.isPending,
    dirty: keys.some(dirty),
    invalid: !!tried[section] && sectionErrors.some(Boolean),
  });

  return (
    <Tabs value={tab} onValueChange={(t) => { setTab(t); window.history.replaceState(null, "", `#${t}`); }} className="gap-5">
      <div className="-mx-4 overflow-x-auto overflow-y-hidden px-4 md:mx-0 md:px-0">
        <TabsList>
          <TabsTrigger value="profile">Business profile</TabsTrigger>
          <TabsTrigger value="knowledge">Knowledge</TabsTrigger>
          <TabsTrigger value="spots">{motel ? "Rooms" : "Tables"}</TabsTrigger>
          {!motel && <TabsTrigger value="menu">Pickup menu</TabsTrigger>}
          <TabsTrigger value="voice">Voice and language</TabsTrigger>
          <TabsTrigger value="handling">Call handling</TabsTrigger>
          <TabsTrigger value="recording">Recording and privacy</TabsTrigger>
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
            <Field label="Type of business" hint={business.demo ? undefined : "Ask whoever set up your account to change this."}>
              {(p) => (
                <Select value={profile.type} disabled={!business.demo} onValueChange={(v) => set("profile", { ...profile, type: v as Settings["profile"]["type"] })}>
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
                  <SelectContent>{[...new Set([...timezones, profile.timezone])].map((z) => <SelectItem key={z} value={z}>{z.replace(/^\w+\//, "").replaceAll("_", " ")}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </Field>
          </div>

          <fieldset>
            <legend className="text-sm font-medium">Opening hours</legend>
            <div className="mt-2 divide-y rounded-xl border">
              {hours.map((h, i) => {
                const update = (patch: Partial<typeof h>) => set("hours", hours.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                const periods: Period[] = [h, ...(h.more ?? [])];
                const change = (n: number, patch: Partial<Period>) => (n === 0 ? update(patch) : update({ more: h.more!.map((p, m) => (m === n - 1 ? { ...p, ...patch } : p)) }));
                return (
                  <div key={h.day} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-2 py-2.5 sm:px-3">
                    <span className="w-24 text-sm font-medium">{h.day}</span>
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Switch size="sm" checked={!h.closed} onCheckedChange={(on) => update({ closed: !on })} aria-label={`Open on ${h.day}`} />
                      {h.closed ? "Closed" : "Open"}
                    </label>
                    {!h.closed && (
                      <span className="ml-auto flex flex-col items-end gap-2">
                        {periods.map((p, n) => (
                          <span key={n} className="flex items-center gap-1 text-sm sm:gap-2">
                            <Input type="time" required value={p.open} onChange={(e) => change(n, { open: e.target.value })} aria-label={`${h.day} opens${n ? " again" : ""} at`} aria-invalid={(tried.profile && badPeriod(p)) || undefined} className="w-26 px-1.5 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-30 sm:px-2.5" />
                            <span className="text-muted-foreground">to</span>
                            <Input type="time" required value={p.close} onChange={(e) => change(n, { close: e.target.value })} aria-label={`${h.day} closes${n ? " again" : ""} at`} aria-invalid={(tried.profile && badPeriod(p)) || undefined} className="w-26 px-1.5 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-30 sm:px-2.5" />
                            {n > 0
                              ? <Button type="button" variant="ghost" size="icon-sm" onClick={() => update({ more: h.more!.filter((_, m) => m !== n - 1) })}><Trash2 aria-hidden /><span className="sr-only">Remove these hours</span></Button>
                              : <Button type="button" variant="ghost" size="icon-sm" disabled={periods.length > 2} title="Add hours after a break" onClick={() => update({ more: [...(h.more ?? []), { open: "17:00", close: "22:00" }] })}><Plus aria-hidden /><span className="sr-only">Add more hours on {h.day}</span></Button>}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">A closing time earlier than the opening time means after midnight. For all day, use midnight for both.</p>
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

      <TabsContent value="spots">
        <SettingsSection
          title={motel ? "Rooms" : "Tables"}
          description={motel ? "The assistant gives each booking a room of the type the guest asked for, and stops when none is left." : "The assistant gives each party the smallest table that fits, and stops when none is free."}
          {...sectionProps("spots", ["spots"], [errors.spots])}
        >
          {spots.length === 0 && (
            <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              No {word}s yet. Until you add them, the assistant only counts {motel ? "how many rooms are booked against the limit set up for you" : "seats against the limit set up for you"}.
            </p>
          )}
          <ul className="space-y-2">
            {spots.map((s, i) => {
              const update = (patch: Partial<typeof s>) => set("spots", spots.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
                  <Input value={s.name} maxLength={20} onChange={(e) => update({ name: e.target.value })} aria-label={`Name of ${word} ${i + 1}`} placeholder={motel ? "101" : "1"} className="w-28 font-medium" />
                  {motel && <Input value={s.kind} maxLength={50} onChange={(e) => update({ kind: e.target.value })} aria-label={`Type of room ${s.name}`} placeholder="Queen" className="w-40" />}
                  <Input type="number" min={1} max={50} value={s.seats} onChange={(e) => update({ seats: Number(e.target.value) })} aria-label={`${motel ? "Guests" : "Seats"} for ${word} ${s.name}`} className="w-20" />
                  <span className="text-muted-foreground">{motel ? "guests at most" : "seats"}</span>
                  <Button type="button" variant="ghost" size="icon" onClick={() => set("spots", spots.filter((_, j) => j !== i))}><Trash2 aria-hidden /><span className="sr-only">Remove {word} {s.name}</span></Button>
                </li>
              );
            })}
          </ul>
          {motel && spots.length > 0 && <p className="text-xs text-muted-foreground">Use the same words for the type as in your topics, such as Queen or King. That is what callers ask for.</p>}
          {show("spots", errors.spots) && <p className="text-xs font-medium text-destructive">{errors.spots}</p>}
          <div className="flex flex-wrap gap-2">
            {[1, 5].map((n) => (
              <Button
                key={n} type="button" variant="outline"
                onClick={() => {
                  const next = [...spots];
                  for (let i = 0; i < n; i++) {
                    const last = next.at(-1);
                    next.push(last ? { ...last, name: /\d$/.test(last.name) ? following(last.name) : "" } : { name: motel ? "101" : "1", seats: 2, kind: motel ? "Queen" : "" });
                  }
                  set("spots", next);
                }}
              >
                <Plus aria-hidden /> {n === 1 ? `Add a ${word}` : `Add ${n} ${word}s`}
              </Button>
            ))}
          </div>
        </SettingsSection>
      </TabsContent>

      {!motel && (
        <TabsContent value="menu">
          <SettingsSection
            title="Pickup menu" description="Add dishes here and the assistant takes phone orders for them, for pickup the same day. Leave it empty to take no orders."
            {...sectionProps("menu", ["menu"], [errors.menu])}
          >
            {menu.length === 0 && <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No dishes yet, so phone orders are off.</p>}
            <ul className="space-y-2">
              {menu.map((m, i) => {
                const update = (patch: Partial<typeof m>) => set("menu", menu.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                return (
                  <li key={i} className="flex items-center gap-2 text-sm">
                    <Input value={m.name} maxLength={80} onChange={(e) => update({ name: e.target.value })} aria-label={`Dish ${i + 1}`} placeholder="Carne asada plate" className="max-w-sm flex-1" />
                    <span aria-hidden>$</span>
                    <Input type="number" min={0} max={1000} step="0.01" value={m.price} onChange={(e) => update({ price: Number(e.target.value) })} aria-label={`Price of ${m.name || `dish ${i + 1}`}`} className="w-24" />
                    <Button type="button" variant="ghost" size="icon" onClick={() => set("menu", menu.filter((_, j) => j !== i))}><Trash2 aria-hidden /><span className="sr-only">Remove {m.name || `dish ${i + 1}`}</span></Button>
                  </li>
                );
              })}
            </ul>
            {show("menu", errors.menu) && <p className="text-xs font-medium text-destructive">{errors.menu}</p>}
            <Button type="button" variant="outline" onClick={() => set("menu", [...menu, { name: "", price: 0 }])}><Plus aria-hidden /> Add a dish</Button>
          </SettingsSection>
        </TabsContent>
      )}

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
                  </div>
                );
              })}
            </div>
            {voices.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Your voice was picked when your account was set up. Ask whoever set it up to change it.</p>}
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
        <SettingsSection title="Call handling" description="When the assistant picks up, and when it hands a caller to a person." {...sectionProps("handling", ["handling"], [errors.transfer, handling.mode === "staff-first" ? errors.ring : null, errors.max, errors.notify])}>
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
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {handling.mode === "staff-first" && (
              <Field label="Ring staff for" hint={handling.ringsAtCarrier ? "Your phone company sets this. Change it there." : "Seconds before the assistant picks up."} error={show("handling", errors.ring)}>
                {(p) => <Input {...p} type="number" min={5} max={60} disabled={handling.ringsAtCarrier} value={handling.ringDelay} onChange={(e) => set("handling", { ...handling, ringDelay: Number(e.target.value) })} />}
              </Field>
            )}
            <Field label="Transfer callers to" hint="Used when a caller asks for a person." error={show("handling", errors.transfer)}>
              {(p) => <Input {...p} type="tel" value={handling.transferNumber} placeholder="+1 (520) 555-0100" onChange={(e) => set("handling", { ...handling, transferNumber: e.target.value })} />}
            </Field>
            <Field label="Text new bookings to" hint="Optional. Once texting is connected." error={show("handling", errors.notify)}>
              {(p) => <Input {...p} type="tel" value={handling.notifyNumber} onChange={(e) => set("handling", { ...handling, notifyNumber: e.target.value })} />}
            </Field>
            <Field label="Longest call" hint="Minutes. Keeps costs predictable." error={show("handling", errors.max)}>
              {(p) => <Input {...p} type="number" min={2} max={30} value={handling.maxMinutes} onChange={(e) => set("handling", { ...handling, maxMinutes: Number(e.target.value) })} />}
            </Field>
          </div>
        </SettingsSection>
      </TabsContent>

      <TabsContent value="recording">
        <SettingsSection title="Recording and privacy" description="What callers are told at the start of a call, and what is kept afterwards." {...sectionProps("recording", ["disclosure"], [])}>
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
            label="Record calls" description="Keep the sound of each call so you can listen later. The written transcript is kept either way."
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
          <Field label="Keep recordings and transcripts" hint="After this they are deleted for good. The one-line summary, the booking and any message stay.">
            {(p) => (
              <Select value={String(disclosure.keepDays)} onValueChange={(v) => set("disclosure", { ...disclosure, keepDays: Number(v) })}>
                <SelectTrigger {...p} className="w-full sm:w-64"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {keepChoices.map(([days, label]) => <SelectItem key={days} value={String(days)}>{label}</SelectItem>)}
                  {!keepChoices.some(([days]) => days === disclosure.keepDays) && <SelectItem value={String(disclosure.keepDays)}>{disclosure.keepDays} days</SelectItem>}
                </SelectContent>
              </Select>
            )}
          </Field>
          <p className="text-sm text-muted-foreground">To delete one call, open it in Calls. To delete everything about one person, open them in Guests.</p>
        </SettingsSection>
      </TabsContent>
    </Tabs>
  );
}
