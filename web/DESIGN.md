# Hostline front end

The owner app and landing page for the AI phone agent. Everything runs on sample data.
"Hostline" is a working name; change it in `src/lib/brand.ts`.

```
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm run lint
```

| Route | Screen |
|---|---|
| `/` | Landing page |
| `/login`, `/signup`, `/set-password` | Sign in, how to get started, choose a password from a one-time link |
| `/dashboard` | Stats, live strip, tonight's map, recent calls, first-run checklist |
| `/live` | Live calls and the live transcript sheet |
| `/calls` | Call log with filters and the detail drawer |
| `/reservations` | 3D floor and room map with the time scrubber |
| `/settings` | Five settings tabs |
| `/follow-ups` | Real messages from the backend: sort, read the call, mark done |
| `/insights`, `/test-call`, `/guests`, `/messages`, `/orders`, `/offers` | Preview screens: designed on sample data, not built (see below) |
| `/roadmap` | Why each preview feature exists, where the idea came from, what it needs |
| `/components` | Gallery of every standard component and its states |

The **Demo** menu in the top bar plays a sample call on request, makes loading fail (to see
error states) and resets the sample data. The "Blue Door Café" location is empty on purpose:
it shows the empty states and the onboarding checklist.

## Stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind 4, shadcn/ui on Radix,
Motion (`motion/react`), React Three Fiber + drei + postprocessing, Recharts, lucide-react,
TanStack Query, next-themes, sonner.

`next.config.ts` turns on `cacheComponents`, so nothing may read the clock or `Math.random()`
while rendering. Browser-only values come through the hooks in `src/hooks/use-browser.ts`.
Read `AGENTS.md` before changing Next.js code: this version differs from older ones.

## Design tokens

All tokens are CSS variables in `src/app/globals.css`, with a `:root` (light) and `.dark` set,
and are exposed to Tailwind in the `@theme inline` block.

| Token | Tailwind | Meaning |
|---|---|---|
| `--primary` | `bg-primary`, `text-primary` | Pine teal `#0f5c55` (dark mode `#5cc4b8`). Actions and the one emphasised stat. |
| `--brand-soft`, `--brand-ink` | `bg-brand-soft` | Tinted surfaces: selected nav item, assistant's bubbles. |
| `--ok` | `bg-ok`, `bg-ok-soft`, `text-ok-ink` | Reserved, confirmed, booked. |
| `--pending` | `bg-pending…` | Pending, needs attention, cautions. |
| `--danger` | `bg-danger…` | Missed, failed, hung up, errors. |
| `--live` | `bg-live…` | Happening right now. Always with the pulsing dot. |
| `--free` | `bg-free…` | Free table or room. |
| `--background`, `--card`, `--muted`, `--border` | shadcn names | Green-tinted neutral greys. |
| `--font-sans` | `font-sans` | Geist. All interface text. |
| `--font-display` | `font-display` | Young Serif. Landing and sign-in headings only. |
| `--radius` | `rounded-*` | 0.75rem base. Cards use `rounded-2xl`. |
| shadows | `shadow-soft`, `shadow-lift` | Resting cards, and things that float. |
| motion | `animate-live`, `animate-pop`, `.map-pulse`, `.map-pop` | 150–300 ms. All switched off under `prefers-reduced-motion`. |

Each status has three shades: the solid colour, a `-soft` background and an `-ink` text colour
that passes AA on the soft background. Status is never shown by colour alone: chips carry a
word, map spots carry a label and are mirrored in the list beside the map.

The 3D map cannot read CSS variables, so its colours are duplicated in `src/lib/tokens.ts`
(`mapColors.light` and `mapColors.dark`). Change both places together.

## Components

| Component | File | States |
|---|---|---|
| Button, Input, Select, Switch, Tabs, Table, Dialog, Sheet, Tooltip, Toast | `src/components/ui/*` (shadcn) | default, hover, focus, disabled, invalid |
| `OutcomeChip`, `StatusChip`, `LanguageBadge` | `components/app/chips.tsx` | one per outcome and status |
| `LiveIndicator`, `LiveDot` | `components/app/live-indicator.tsx` | pulsing, still under reduced motion |
| `StatCard`, `CountUp` | `components/app/stat-card.tsx` | default, brand, skeleton |
| `EmptyState`, `ErrorState`, `CardSkeleton` | `components/app/states.tsx` | used by every screen |
| `AppShell`, `BusinessSwitcher`, `ThemeToggle` | `components/app/*` | sidebar open or collapsed, bottom nav on phones |
| `OnboardingChecklist` | `components/app/onboarding.tsx` | first run |
| `CallCard`, `LiveTranscriptSheet` | `components/calls/*` | live, booked; auto-scroll and "Jump to latest" |
| `TranscriptBubble` | `components/calls/transcript.tsx` | caller, assistant, note, still speaking |
| `AudioPlayer` | `components/calls/audio-player.tsx` | paused, playing, seeking |
| `CallDetailSheet`, `ReservationDetail` | `components/calls`, `components/floor` | with and without a booking |
| `FloorView` | `components/floor/floor-view.tsx` | picks 3D or flat; falls back to flat if 3D fails |
| `FloorMap3D`, `FloorMap2D` | `components/floor/*` | free, reserved, pending, live, selected, just booked |
| `TimeScrubber`, `SpotList` | `components/floor/*` | restaurant (15-minute steps), motel (days) |
| `SettingsSection`, `Field`, `ToggleRow` | `components/settings/form.tsx` | clean, unsaved, invalid, saving |

Three.js is imported only by `floor-map-3d.tsx`, which `floor-view.tsx` loads with
`next/dynamic` on the Reservations page. The flat map is used below 768px, when the visitor
prefers reduced motion, when they choose "Flat", and if WebGL fails.

## Where to connect real data

Everything the screens read goes through two layers. Replace the bodies; the screens do not change.

| What | Where | Replace with |
|---|---|---|
| Calls, bookings, floor plans, settings, businesses | `src/lib/api.ts` (`fetchCalls`, `fetchBookings`, `fetchFloorPlans`, `fetchSettings`, `fetchBusinesses`, `saveSettings`) | `fetch` calls to your API. Shapes are in `src/lib/types.ts`. |
| Live calls and transcript | `src/lib/live/store.ts`: the line `export const liveSource = createMockSource()` | A `LiveSource` that opens a WebSocket or SSE stream and emits the events in `src/lib/live/types.ts`. |
| `useLiveCalls`, `useLiveTranscript` | `src/hooks/use-live.ts` | Nothing. They read the store, whatever feeds it. |
| "Now" | `src/lib/clock.ts` | The real clock in the business's time zone. Today it returns a fixed sample moment (22 Dec 2026, 7:40 PM) so server and browser render the same thing. |
| Sample data | `src/lib/mock/*` | Delete once the API is connected. |
| Stubs | `sendAssist`, `previewVoice` in `src/lib/api.ts` | The staff-assist endpoint, real voice samples. |
| Recordings | `components/calls/audio-player.tsx` | An `<audio>` element and the real waveform. Playback is simulated and silent today. |
| Demo menu | `components/app/demo-controls.tsx` and its use in `shell.tsx` | Delete. |

Live events the server needs to send:

```ts
{ type: "call.started",     call }                       // a card appears and pulses
{ type: "transcript.delta", callId, line }               // words arrive; line.partial while speaking
{ type: "spot.held",        hold }                       // the table or room turns blue on the map
{ type: "booking.created",  callId, booking, message }   // it turns green, pops, and the toast shows `message`
{ type: "call.ended",       callId, record }             // the call moves to the call log
```

`floorPlan` JSON (`FloorPlan` in `src/lib/types.ts`): a `kind` (`restaurant` or `motel`),
a `width` and `depth` in metres, `spots` (id, label, x, z, w, d, shape, seats or room kind) and
optional `decor` (bar, entrance, walkway). Both maps are drawn from it, so a new layout needs
no code. Three samples are in `src/lib/mock/floor-plans.ts`.

A booking's `start` and `end` are minutes of the day for tables and days from today for rooms.

## Preview features

Seven features are screens only. Each carries a "Preview, not connected yet" banner or tag.

- `src/lib/features.ts` is the single source of the context: what, why, where the idea was seen
  (with links, checked 22 Dec 2026), how ours differs, and what the backend needs.
  The banners and `/roadmap` both read it.
- Sample data: `src/lib/mock/previews.ts`, shapes in `src/lib/preview-types.ts`,
  read and changed through `usePreview` in `src/hooks/use-data.ts`. Changes last until reload.
- "Take over this call" is a button in the live transcript sheet.
- `/test-call` matches keywords against the topics in Settings. It is not the real assistant.
- Answering a question on `/insights` really adds a topic to the (sample) settings.

**Follow-ups is built.** It is the pattern for the others: endpoints in `app/routes/api.py`, client in
`src/lib/backend.ts`, hooks in `use-data.ts`. The rewrite in `next.config.ts` sends `/api/*` to `BACKEND_URL`
(default `http://127.0.0.1:8000`). 
**Demo and real accounts are separate.** "See a demo" opens the made-up businesses (`demo: true`) with no account.
A signed-in owner gets their own businesses from `/api/me` and never sees sample data: any screen not listed in
`src/lib/screens.ts` says it isn't connected yet. Add its path there once its data is real.

To ship one: build its endpoint, move its data out of `usePreview`, remove its `PreviewNotice`
and its entry in `features.ts`, and move its link from `previewNav` to `nav` in `shell.tsx`.
Remove `/roadmap` before launch: it names other companies and is for the team only.

## Placeholders to replace before launch

- The name "Hostline" and the mark in `components/app/brand-mark.tsx`.
- Prices on the landing page. They are marked "Sample prices, not final" on the page.
- Testimonials. They are invented and labelled as sample quotes on the page.
- All people, businesses and phone numbers in `src/lib/mock`. They are fictional.
