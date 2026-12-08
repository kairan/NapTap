---
name: NapTap
description: A baby-care log for one parent and one phone, under a sky that follows the hour.
# A mirror of the main roles in src/naptap/tokens.css, which is the source of truth. Each key here
# is a token's name without the --naptap- prefix; src/guards/design-doc.test.ts checks that every
# value matches tokens.css, so this block cannot drift.
colors:
  sky-dawn-1: "#1f2b63"
  sky-dawn-4: "#d49a8c"
  sky-day-1: "#25528f"
  sky-day-4: "#7fa9d8"
  sky-dusk-1: "#1c1d4a"
  sky-dusk-4: "#eb9f80"
  sky-night-1: "#03051a"
  sky-night-3: "#16163c"
  white: "#ffffff"
  white-a16: "rgba(255, 255, 255, 0.16)"
  ink: "#2b1f4d"
  moon: "#d9daf2"
  lavender-a16: "rgba(200, 196, 255, 0.16)"
  now: "#ffb08f"
  glass-a26: "rgba(28, 18, 52, 0.26)"
  glass-day-a50: "rgba(12, 34, 78, 0.5)"
  glass-dusk-a62: "rgba(18, 14, 52, 0.62)"
  glass-night-a68: "rgba(8, 10, 36, 0.68)"
  sleep: "oklch(0.72 0.16 145)"
  breast: "oklch(0.74 0.14 350)"
  medicine: "oklch(0.64 0.2 25)"
  diaper: "oklch(0.7 0.11 195)"
  health: "oklch(0.72 0.12 40)"
  sleep-nap: "oklch(0.8 0.1 295)"
  sleep-night: "oklch(0.78 0.1 245)"
  sleep-active: "oklch(0.9 0.11 295)"
typography:
  hero:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "clamp(32px, 11vw, 44px)"
    fontWeight: 250
    lineHeight: 1
  display:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1.05
  heading:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "22px"
    fontWeight: 500
    lineHeight: 1
  title:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.35
  meta:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.35
  chip:
    fontFamily: "Geist, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.1
rounded:
  radius-12: "12px"
  radius-16: "16px"
  radius-22: "22px"
  radius-28: "28px"
  radius-34: "34px"
  radius-pill: "999px"
  radius-round: "50%"
spacing:
  space-4: "4px"
  space-8: "8px"
  space-12: "12px"
  space-16: "16px"
  space-24: "24px"
  dock-clearance: "92px"
components:
  button-secondary:
    backgroundColor: "{colors.white-a16}"
    textColor: "{colors.white}"
    rounded: "{rounded.radius-16}"
    height: "46px"
  button-primary:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.radius-16}"
    height: "46px"
  activity-circle:
    backgroundColor: "{colors.glass-a26}"
    rounded: "{rounded.radius-round}"
    size: "48px"
  glass-card:
    backgroundColor: "{colors.glass-a26}"
    rounded: "{rounded.radius-22}"
  tab-bar:
    rounded: "{rounded.radius-28}"
  sheet:
    rounded: "{rounded.radius-34}"
    padding: "10px 16px 24px"
---

# Design System: NapTap

This file is how NapTap looks and moves, and why. Read it before you build or change any screen.
It sits beside three other sources, and each one owns something different:

- **`src/naptap/tokens.css`** holds every value: colour, type, space, radius, shadow and motion.
  It is the source of truth. If this file and that one disagree, `tokens.css` wins and this file
  has a bug.
- **`/design`** shows every component with all of its states, in each of the four skies. It runs
  in development, or in a build made with `NEXT_PUBLIC_DESIGN_PAGE=1`. Its card text lives in
  `src/naptap/design/catalog.ts`.
- **`PRODUCT.md`** and **`GLOSSARY.md`** hold what the product does and the words it uses for it.
  Copy is pt-PT first and English in full, through `t()` in `src/naptap/i18n.ts`.

## Product

NapTap is a baby-care log for one parent and one phone: sleeps, feeds, diapers, medicine and
the parent's own event types, logged one-handed at any hour and kept on the phone. `PRODUCT.md`
holds the product, its audience and its voice; `GLOSSARY.md` holds the words. This file is the
design brief that design skills (craft, Impeccable) read first. Extend it in place; don't swap
it for another template.

## Overview

**Creative North Star: "The Night Window"**

The phone is a window onto the sky outside. Its light follows the hour: dawn at 06:00, day at
09:00, dusk at 17:00, night at 21:00. Everything the parent reads sits on glass laid over that sky.
At three in the morning the window has gone dark, and the interface has dimmed with it. Text
stays legible, nothing glows, and the controls move more calmly. At noon the same screen is a
flat, light blue. The parent never has to set any of this. Conta can pin one sky for a parent who
wants it.

The feel is **calm, legible, tactile**. Calm: the sky does the decorating, and no screen shouts
for attention. Legible: white text on tinted glass stays above 4.5:1 on every sky, free-standing
secondary text never drops below 13px, and numbers use tabular figures. Tactile: a tap squashes the control and
springs it back, and a running timer breathes, so a half-asleep thumb knows it hit.

NapTap is an **Operate** surface. Success means the parent checks the day and logs the next thing,
one-handed, at any hour. Familiar patterns win over invention, and the brand lives in precise
details: the serif numbers, the sky arc, the breathing ring.

### Principles

1. **One thumb, any hour.** Main actions sit in the bottom half of the screen. Every target is at
   least 44px, and a page's main action has the bottom dock to itself.
2. **The new row is the confirmation.** A one-tap log shows no toast and offers no undo. The row
   appears in the list at once, and a mistake is fixed from that row's edit page. The one
   exception is a row that did not come from a tap on this phone: the assistant toast.
3. **Night dims, never glows.** At night, fills turn into tints. The primary button becomes a
   ring and a heavier weight instead of a white slab, and springs damp down. Nothing bright
   lands on a dark-adapted eye.
4. **Say it, don't flash it.** States are words and shapes: **Acordou**, a stop square, a ring,
   a dashed span. Colour only adds to them. Seconds tick only on running rows and live cards;
   Hoje's big number stays in whole minutes. A logger page's hero is the exception that does not
   tick: on a finished entry it shows the seconds (`5min 3 s`), because the sides and the pause
   it adds up are typed to the second on the duration wheels.
5. **Ranges, not predictions.** Guidance is a band for the baby's age, or a clock window
   ("Próximo sono 13:45 – 14:30"). It is never a countdown or an exact predicted minute.
6. **Failure keeps the screen.** A save that fails changes nothing. The sheet or page stays
   open and says what went wrong inside itself.
7. **Reuse before you add.** Every screen is built from the components below. A new value goes
   into `tokens.css` first, and a new component goes into `/design` along with its states.

**Key Characteristics:**

- Four clock-driven sky gradients, painted behind everything (`.sky-dawn|day|dusk|night`).
- Translucent glass surfaces with a 20px blur, tinted per sky, and a white hairline edge.
- Geist for the interface; Fraunces for dates, logged figures and titles that should feel written.
- Round activity circles, pill tabs, generous radii that scale with the size of the box.
- Motion on springs (`src/motion/springs.ts`), calmer at night, removed under reduced motion.

## Colors

The palette is the sky plus white light. Colour carries an activity's identity. It never carries
meaning on its own.

### Skies

Each sky is a vertical gradient through four stops (night has three). The stops are tokens
(`--naptap-sky-<sky>-1…4`), and Conta's sky swatches reuse them.

- **Dawn** (`#1f2b63 → #3d4c8c → #7d72a8 → #d49a8c`): deep indigo with a thin peach band at the
  horizon and no stars. Cards take the sky's own violet (`--naptap-indigo-25-a58`), so they don't
  read as dark slabs.
- **Day** (`#25528f → #3a70ae → #5890c8 → #7fa9d8`): a flat, light blue. Cards are blue glass
  (`--naptap-glass-day-a50`).
- **Dusk** (`#1c1d4a → #45387a → #9a5d8d → #eb9f80`): indigo through plum to coral. Glass carries
  more ink here (`--naptap-glass-dusk-a62`), so white text holds 4.5:1 over the coral.
- **Night** (`#03051a → #0a0f2e → #16163c`): near-black navy. Text is **moon** (`#d9daf2`), not
  white, and glass is the darkest (`--naptap-glass-night-a68`).

### Light and ink

- **White** (`#fff`) and its alpha steps (`--naptap-white-a04` … `-a95`): all text on the three
  lit skies, hairlines (a10–a18), glass fills and secondary buttons (a14–a16), and the selected
  tab pill (a92).
- **Ink** (`#2b1f4d`): the text on any white surface: the primary button, the selected tab, a
  pressed choice.
- **Moon** (`#d9daf2`): night's text. Its alphas (a55–a82) are night's muted text.
- **Lavender** (`rgba(200, 196, 255, …)`): night's accent. It is the tint of a pressed choice,
  the focus ring and the edges of night's fields.
- **Now** (`#ffb08f`): the current minute on Dia's track and the "awake" span. Nothing else uses it.

### Glass

One tint base per sky, with the alpha setting its strength: `--naptap-glass` (dusk violet, the
default), `-dawn`, `-day`, `-dusk`, `-night`. The nav, the timeline, cards, lists and circles all
take their sky's glass. Under `prefers-contrast: more`, glass turns solid ink
(`--naptap-indigo-15b-a92`) with a firm `white-a72` edge.

### Activities

One hue per built-in activity, in OKLCH, defined once and read by the glyph, the strip mark and
the live card:

- **Sono** `--naptap-sleep` (green 145°)
- **Amamentação** `--naptap-breast` (pink 350°)
- **Remédio** `--naptap-medicine` (red 25°)
- **Fralda** `--naptap-diaper` (cyan 195°)
- **Saúde** `--naptap-health` (orange 40°)

A **sleep entry** takes its kind's colour instead, wherever an entry is shown (Hoje's rows,
Diário, Semana's bars, the sleep logger): `--naptap-sleep-nap` (lavender 295°) for a nap,
`--naptap-sleep-night` (lunar blue 245°) for the night, and `--naptap-sleep-active` (a brighter
lavender) for a sleep running now. The Sono circle keeps `--naptap-sleep`: it is the activity, not
an entry.

A **custom event type** takes one of 60 swatches (white and five neutrals, then 18 hues in three
shades: `--naptap-event-<hue>[-light|-deep]` at OKLCH L 88/78/69) through the `naptap-color-*`
class, which sets `--cc`. Each custom **icon** has its own tone (`--naptap-icon-*`, read as
`--tone`). Glyph backgrounds are the hue mixed 26% into transparent.

### Named Rules

**The White Text Rule.** On dawn, day and dusk, body text is white at 0.86 or more, on glass that
keeps it above 4.5:1 (5.8:1 on cards). If a new surface sits on the light end of a gradient,
give it the darker glass, not darker text.

**The Moonlight Rule.** At night, nothing is pure white at full size. Text is moon, and fills are
white at 0.07–0.12. A bright white surface at night is a bug.

**The No New Hex Rule.** No colour is written outside `tokens.css`. Take a role first (white
alpha, ink, moon, lavender, glass, an activity), then the palette. If neither fits, add a token
under the right family and say why in the PR.

## Typography

**Body font:** Geist (from `next/font`, `--font-sans`), with the system sans as fallback.
**Display font:** Fraunces, variable (`--naptap-font-display` = `var(--font-sky-serif), Georgia, serif`).
**Mono:** Geist Mono, outside the sky only.

**Character:** Geist is quiet and exact for the controls, and its thin weight carries Hoje's big
number. Fraunces makes the things a parent *reads*, the dates, the logged durations, page and
sheet titles, the time wheels, feel written in a diary rather than printed by a machine.

### Hierarchy

| Role | Token | Size | Use |
| --- | --- | --- | --- |
| Hero number | `--naptap-fs-hero-lg` | clamp(32px, 11vw, 44px) | Hoje's big duration in the state card (Geist, thin 250, tabular). |
| Hero | `--naptap-fs-hero` | clamp(30px, 10vw, 40px) | A logger page's big duration (Fraunces, light). |
| Display | `--naptap-fs-display` | 28px | Conta's and Rotina's title (Fraunces, medium). |
| Display small | `--naptap-fs-display-sm` | 26px | Dia's date line, a logger page's title, the selected wheel digit (Fraunces). |
| Stat | `--naptap-fs-stat` | 24px | Day summary figures (Fraunces). |
| Heading | `--naptap-fs-heading` | 22px | Sheet titles and wheel digits (Fraunces). |
| Title | `--naptap-fs-title` | 18px | The baby's name in the top row; dialog titles. |
| Lead | `--naptap-fs-lead` | 17px | A week day's heading; a journal day's number. |
| Body | `--naptap-fs-body` | 16px | Body copy, and **every field**. |
| Callout | `--naptap-fs-callout` | 15px | A medicine dose; Rotina's age text. |
| Small | `--naptap-fs-small` | 14px | Button labels; live-card copy; Conta's notes. |
| Meta | `--naptap-fs-meta` | 13px | Hints, times, row meta, tab labels, Dia's hour axis. |
| Chip | `--naptap-fs-chip` | 12px | A label packed into a small space: a pill or badge, a circle's label, a button's second line, a label on Dia's track, Semana's hour axis. |

Weights: 250 thin, 300 light, 400 regular, 500 medium, 600 semibold (the default for labels and
titles), 700 bold. Leading runs from `--naptap-leading-100` (numbers) to `-145` (paragraphs).
Tracking is slightly negative on large type (`-minus-1` … `-minus-3`) and positive only on
uppercase labels (`--naptap-tracking-4` … `-10`).

### Named Rules

**The 13px Floor.** Free-standing text (a hint, a time, a row's meta) never goes below 13px. A
label packed into a small space (a pill or badge, a circle's label, a button's second line, a
label on Dia's track or Semana's hour axis) may sit at 12px. Nothing is smaller.

**The 16px Field Rule.** Every `input`, `textarea` and `select` is 16px or more, or iOS zooms
the page on focus and strands the sheet (`src/guards/field-font.test.ts`).

**The Name The Element Rule.** `.sky button { font: inherit }` beats a bare class. A button's
font, colour and letter-spacing go on `button.naptap-x`, as longhands
(`src/guards/button-font.test.ts`).

**The Tabular Rule.** Times and durations use `.naptap-tabular` (tabular figures), so a ticking
`12min 7 s` never jitters.

## Layout

- **Phone first.** Design at 390×844 and check at 360. The shell centres the app at
  `max-width: 560px` on larger screens, and the sky fills the rest of the window.
- **The root is the viewport.** `.sky` is `100dvh` with `overflow: hidden`. Each screen scrolls
  inside its own region (`.naptap-scroll`, `.naptap-timeline`, `.naptap-edit-body`), so the tab
  bar and the docks never move.
- **Gutters** are 16px (`--naptap-space-16`) at the screen edge. Glass panels inset 12px from the
  edge.
- **The tab bar floats.** It sits 12px above the bottom plus the safe area. A scrolling screen
  ends with `--naptap-dock-clearance` (92px) plus `--naptap-safe`, so its last row clears the bar.
- **Rhythm.** Use 4, 8, 12 and 16 between elements; 2 between a label and its meta; 24 at a
  sheet's foot. The odd steps in `tokens.css` (5, 7, 11, 13) are optical fixes inside one
  component. Don't reach for them in new layout.
- **Targets.** 44px minimum for a tap (rows, icon buttons). 46px for a button, 48px for an
  activity circle, 40px for a row's stop button inside a 44px row.
- **Docks.** A logger page has a top row (round back arrow at the left, trash at the right), a
  scrolling body, and a bottom dock with a hairline top edge. The dock holds the main action alone,
  or the main action under a row of two.
- **The keyboard** shrinks the page (`interactiveWidget: "resizes-content"`), so a dock stays
  above it.

## Elevation & Depth

The sky is the depth. Surfaces are **glass**: a translucent tint of their sky, a 20px blur with
140% saturation (`--naptap-glass-filter`), and a 1px white hairline (`white-a18`; `white-a10` at
night). Glass is never lifted with a shadow.

### Shadow Vocabulary

- **Sheet** (`--naptap-shadow-sheet`, `0 -10px 40px -10px`; `-day` on day): a sheet that rises
  from the bottom over the page.
- **Add button** (`--naptap-shadow-fab`, `0 14px 28px -10px`): Dia's round add button, the only
  floating action.
- **Toast** (`--naptap-shadow-toast`, `0 6px 24px`): the assistant toast above the tab bar.
- **Knob** (`--naptap-shadow-knob`): a switch's thumb.
- **Rings** (`--naptap-ring-*`): `breathe-in`/`breathe-out` pulse a running circle's border;
  `alive-*` pulse a running log button; `selected` marks a picked swatch; `gap` cuts a pin out of
  the track.
- **Edges** (`--naptap-edge-*`): inset 1–1.5px hairlines on fields, wheels and swatches.
- **Glows** (`--naptap-glow-sun`, `-moon`): the sun and the moon on the sky arc. Nothing else glows.

### Named Rules

**The Flat Glass Rule.** Cards, lists, circles, the nav and the timeline are flat glass. A shadow
means "this floats over the page and will go away": a sheet, the add button, a toast.

**The Ring Means Running Rule.** A ring that breathes means a timer is running, and nothing else
does. A selection gets a still ring or a white fill.

## Shapes

Every corner is round, and the radius grows with the box. Round (`50%`) for activity circles,
avatars, icon buttons and the sun. Pill (`999px`) for chips, stop buttons and switch tracks. Then
by size: 8–12px for small chips and swatches, 14–16px for buttons and form rows, 20px for a
selected tab, 22px for glass cards and lists, 26–28px for the timeline and the tab bar, 34px for
a sheet. Borders are 1px hairlines, 1.5px on buttons. Strokes in icons follow lucide's 2px.

## Components

Each entry says what the component is, when to use it, what not to do, and its states. `/design`
shows every state in every sky, and the source path is where to start.

`/design` is laid out in four sections, and this file follows them:

- **Foundations**: the skies, colour roles, type, space, radius, depth, motion, springs, the focus
  ring and the minimum sizes. Here they are Colors through Shapes, and Motion.
- **Navigation**: the tab bar, the view switch, a logger's header and dock, and the day picker.
- **Content**: everything else below, from buttons to the sky picker.
- **Flows**: the strips of frames under Flows, further down.

The card text on the board lives in `src/naptap/design/catalog.ts`. When a component is added or
changes how it is used, change its card and its entry here in the same PR.

### Sky root
`src/naptap/shell.tsx`, `shell.css`. The `.sky .sky-<phase>` element that paints the gradient and
sets the type roles for everything inside it. **Use** it once, at the root of the app; every
screen, sheet and logger renders inside it. **Don't** add a second sky, or paint a background on a
screen. States: dawn, day, dusk, night (by the clock, or pinned on Conta).

### Glass card and list (`.naptap-glass`, `.naptap-list`)
`ui/ui.css`. **Use** for any grouped content on a tab: the state card, the recent list, Conta's
groups, the day summary. **Don't** nest glass in glass, or give it a shadow. States: per sky; a
list on day and dawn takes a stronger tint; under more contrast it turns solid ink.

### Tab bar (bottom navigation: Hoje, Dia, Rotina, Conta)
`shell.tsx`, `.naptap-nav`. A floating glass pill of four 46px tabs, each with an icon and a 13px
label. **Use** only for the four top-level tabs. **Don't** add a fifth tab or a badge, or show it
under a sheet or logger (it hides itself, with `visibility: hidden`, while `.is-open-sheet` is
present). States: default (0.92 opacity), current (`aria-current="page"`: a white pill with ink
text; a white-a12 pill at night), focus-visible (a 2px white ring).

### View switch (Diário / Semana)
`day/view-switch.tsx`. One small round button in Dia's top row, named for the view it opens.
**Use** to flip Dia between the day journal and the week. **Don't** turn it into a segmented
pill or move it above the tab bar. States: default, focus-visible.

### Buttons (`.naptap-button`)
`shell.css`, `ui/ui.css`, `motion/log-button.tsx`. 46px tall, 16px radius, 14px label,
1.5px border.

- **Secondary** (the default): white-a16 glass, regular weight. Use for every action that is not
  the page's main one: Retomar, the sides of a feed. On a lit sky inside a logger it takes a dark
  ground (`indigo-17-a60`), so it reads at the light end of the gradient.
- **Form link** (`.naptap-form-link`): transparent, with a hairline border and a semibold label.
  Only **Mais detalhes**, under a quick panel's main action, which opens the full logger page. It
  is quieter than secondary because the panel's own buttons already answer the tap; it is still a
  button, the full width of the panel, not an underlined text link.
- **Primary** (`.naptap-button-primary`): a white fill, ink text, semibold. At night it becomes a
  ring and a heavier weight, not a fill. **One per screen**: the main action in the dock. The
  state's own action leads: **Iniciar** on a new timer, **Parar** while a timer runs, **Terminar**
  while a feed is paused, and Guardar steps back to secondary (`quietSave`). On a finished entry or
  a form, **Guardar** leads and **Retomar** is secondary. A test holds every timer state to one.
- **Choice** (`aria-pressed="true"` inside `.naptap-edit-choices`): a white fill and ink text
  (at night, lavender-a24 with the inset `--naptap-edge-selected-night`, since a tint alone read
  like the chips beside it). Use for picking one of a few options, such as a diaper's
  Molhada/Suja/Ambas or nap/night. A sleep's Tipo presses the kind every screen reads (the pick,
  or the start hour without one), and the page's save stores it, so what is pressed is what is
  kept.
- **Side** (`.is-on` inside `.naptap-edit-sides`): the breast side currently running; at night it
  takes the same tint and edge as a choice.
- **Running** (`data-running` on a `LogButton`): carries a 28px stop disc with the square cut
  out, so it reads as a stop at a glance. Its label is the action (**Acordou**, **Parar**).
- **Disabled**: the label fades to white-a60 (moon-a55 at night), with `cursor: not-allowed`; a
  disabled primary also drops its white fill for a dark ground. Disable a button while its
  action is in flight. Don't disable it to hide an error; say the error instead.
- **Icon button** (`.naptap-edit-icon-btn`): a 44px round glass button for back and remove at
  the top of a logger.

**Don't** make a text link look like a button, put two primaries on one screen, or use a button
for navigation between tabs.

### Activity circle (Sono, Amamentação, Fralda, Remédio, Saúde, a custom type, Novo tipo)
`today/quick-orbs.tsx`, `today.css`. A 48px glass orb with the activity's glyph in its colour and
a 12px label in a solid pill under it, in a row that scrolls sideways. Sono and Amamentação are
always first. **Use** for logging from Hoje. A tap logs at once, or opens the activity's panel
under the row. **Don't** add a circle that navigates elsewhere (Novo tipo is the one exception,
apart at the end), or show more text than the label. States: idle; expanded
(`aria-expanded="true"`, a white border and ring); running (`data-running`, the ring breathes
every 2.2s, a firm white ring under more contrast); reminded (`data-reminded="armed"` for a
still corner bell badge `.naptap-circle-bell`, turning `data-reminded="due"` red with a ringing
bell once the reminder has passed without a newer entry, shown only when notifications are on for
this phone); pressed (a spring squash, see Motion).

### Quick panels (sleep, breastfeeding, diaper, medicine, custom timer)
`today/*-panel.tsx`, `use-quick-panels.ts`. They open under the circles. The sleep and breast
panels **stay open** after a tap, so the next step is already there. The diaper and medicine
panels **close** once they log. **Use** a panel for a log that needs one more choice (a side, a
diaper kind). **Don't** put a form in a panel: anything with times, notes or amounts goes to the
logger page, through **Mais detalhes**. States: closed, open, running (Dormir agora becomes
**Acordou**; Esquerdo/Direito becomes **Parar** and the other side).

### Recent list row (`.naptap-item`)
`today/recent-list.tsx`. A 44px row: glyph, title, the time or span (`10:18 – 10:52`,
`10:18 – Em curso`), value at the right. The whole row opens the entry's edit page. **Use** for
the day's entries, newest first, all of today. **Don't** add swipe actions or inline editing.
A sleep row carries the **sleep glyph and tag** after its title. States: instant (time only),
timed (span), running (seconds tick, and a 40px round stop button tinted with the activity's
colour; a sleep is tagged Ativo), custom (`naptap-color-*`).

### State card and sky arc
`today/today-header.tsx`, `sky-arc.tsx`, `sun-path.tsx`. The arc over Hoje: the day from 0h to
24h, the sun at now, sleep drawn on the track, the typical time awake as a pale band ahead of the
sun. The card under it only informs: the state word (ACORDADO, A DORMIR), the big duration in
whole minutes and "desde as 09:14" inside the arc, the **sleep cards** at its foot, and the next
sleep's window under them.
**Use** it as the top of Hoje only. **Don't** add buttons to it (the one exception is **Definir
nascimento** while the birth date is missing) or a countdown, or another line inside the arc: the
text grows upward, and around midday the sun rides just above the state word. States: awake, asleep, feeding, no birth date, past the window.

### Sleep cards (Soneca total, Entrada sono noturno)
`today/sleep-cards.tsx`, `domain/nap-total.ts`, `domain/bedtime.ts`. Two glass cards at the foot of
Hoje's arc, just under the 0h and 24h labels and outside the frame the state is placed in.
Each has a row glyph and a 12px label, then its figure in 17px semibold. **Soneca total** adds up
today's naps, read as their rows are titled (the parent's pick, or the start hour until they
pick), with their count ("2h 22min · 3 sonecas"), and under it what is left of the nap time for the age in Rotina
("Sobra 1h 8min"). **Entrada sono noturno** is a window: the end of the last nap plus the
wake window, moving while a nap runs ("19:10 – 19:55"). **Use** them only on Hoje, to decide
whether to wake the baby from a late nap. **Don't** show one predicted minute, make a card a
button, or lift the state to make room for them: the sun rides just above the state word at
noon. States: inside the nap time; under its minimum (the figure and the line turn
`--naptap-coral-90`, and the line names the minimum, so colour is not the only sign); over its
maximum; no range (no birth date, or 13 months and up); the night started (a night sleep
began after the last nap: "Já começou"); the window gone by with the baby awake ("Terminou às
18:45"); no nap yet ("Sem soneca"); no birth date ("—").

### Live card
`day/live-cards.tsx`. A running sleep or feed at the top of Diário, tinted with its activity
(`indigo-45` for sleep, `rose-55` for breast). Seconds tick here. A sleep's card takes the running
sleep glyph and the Ativo tag. **Use** only for something running now.

### Day summary
`day/day-summary.tsx`. Figures over Diário: the whole day's sleep, naps, Sono noturno, feeds,
diapers. Fraunces numbers (24px) over 13px meta, with a coloured dot for the activity. **Use** for
a day's totals. **Don't** add charts; Estatísticas was removed on purpose.

### Day journal track and week
`day/journal-track.tsx`, `track-marks.tsx`, `journal-week.tsx`, `timeline-screen.tsx`,
`day-strip.tsx`. Diário draws the day on a vertical hour track: sleeps as blocks (lavender for a nap, lunar blue
for the night, the brighter lavender while one runs, with the Dia, Noite or Ativo tag when the
block has room for two lines), feeds as pins,
instants as marks, the now line in **now** peach, the next sleep's window as a dashed band. Semana
draws one 24-hour strip per day, newest first; its sleep bars take the nap and night colours,
with no tag. **Use** these for time-of-day views. **Don't**
derive a track minute from elapsed milliseconds; see AGENTS.md, "A day is midnight to midnight".

### Day picker (`.naptap-journal-day`)
`day/journal-week.tsx`. Diário's strip of day chips: the weekday (the month on the 1st and the
oldest day) over the date, and a bar under it as long as that day's sleep. The chosen day is
`aria-pressed` and white with ink text (`is-on`). **Use** for picking the day the journal shows.
**Don't** page days with arrows or open a calendar; Semana picks with the phone's own date field.

### Timeline filter chip (`.naptap-week-chip`)
`day/timeline-screen.tsx`. Semana's row of chips, one per kind, each with its glyph. The picked
one is `aria-pressed` and the others fade (`is-dim`); a second tap clears it. **Use** to narrow
the week's strips to one kind. **Don't** allow several filters at once.

### Logger page (edit page, new-entry page, event type page)
`logger/edit-frame.tsx`, `logger.css`. A full-screen page that slides in from the right: icon
buttons at the top, the activity's glyph in a 64px tile, its title in Fraunces, the hero duration,
a glass card of rows, and the dock. **Use** for anything with times, notes, amounts, or a
correction. **Don't** open it as a centred modal, or put two main actions in the dock. States:
new, editing, running (the glyph is ringed, the dock offers Parar or Retomar), with a problem
(inline notice, the page stays open), saving (the dock is disabled), waiting (another timer of its
kind runs: the control stays in place, off, under a dock note that says why), removed elsewhere
(another tab or the assistant removed the entry, or its event type: the page stays and says so in
the dock, with nothing to save or remove; Voltar leaves; `GonePage` in `logger/edit-frame.tsx`).

### Form rows and fields
`logger/rows.tsx`, `drum.tsx`, `measure-row.tsx`, `sleep-kind-row.tsx`, `ui/ui.css`.

- **Row** (`.naptap-edit-row`): label at the left, value or control at the right, hairline
  between rows. Use for every field on a logger page.
- **Time pick** (`.naptap-edit-time`): a glass chip with a date and a 24-hour time. A tap opens
  the **drum**: 24-hour wheels that roll and wrap round, opening under the row. There is no
  AM/PM, whatever the phone's setting. The date uses the phone's own picker.
- **Duration wheel**: hours, minutes and seconds wheels (0–23h) for a Pausa and the sides of a
  feed, or hours and minutes without seconds (0–48h, `maxHours={48}` and `seconds={false}` on
  `DurationRow`) for a reminder's interval.
- **Text field and note** (`.naptap-edit-input`, `.naptap-edit-note`): 16px, glass, an italic
  placeholder, a counter (`0/3000`) under the note.
- **Choices**: buttons with `aria-pressed`, as above.
- **Switch** (`SwitchRow` in `logger/rows.tsx`, for event type settings and a reminder's
  "Depois do último"): a pill track with a knob, `aria-checked`, saved with Guardar.
- **Problem** (`.naptap-edit-problem`): a pale coral notice that says what to fix, in the dock, or
  under the row it is about when that row is the one to fix (a sleep's Pausa longer than the sleep, a
  typed feed Pausa that would end it after now).
  It never closes the page.
- **Overlap note** (`sleep-overlap-note.tsx`): a warning, not a refusal. NapTap saves what was
  typed.
- **Dock note** (`.naptap-dock-note`, `DockNote` in `logger/buttons.tsx`): the overlap note's muted
  look, in the dock right above a control that is off, saying why ("Já há um sono a decorrer").
  A control is never hidden or disabled without one.

**Don't** use the browser's time input on a Sky page, or move a refused value silently. See
AGENTS.md, "Saved means stored as typed".

### Sheets (confirm, discard, picker, baby, Rotina age)
`ui/confirm-sheet.tsx`, `discard-question.tsx`, `picker-sheet.tsx`, `account/baby-sheet.tsx`,
`routine/routine-age-sheet.tsx`. A 34px-radius panel that rises 8px from the bottom over a dim
backdrop, with a grab handle, a 22px title, and its actions stacked full width. **Use** for a
question that must be answered before going on (keep or remove; discard or save), or a short
form (the baby's name and birth date). **Don't** use a sheet for content that scrolls far, or
stack a sheet on a sheet. A discard question takes the form's place instead. Every yes-or-no
question is `ConfirmSheet`, the logger's remove and leave-with-edits questions too; `strong` picks
the primary answer (Manter when removing, Guardar when leaving with edits). States: open, answering
(the confirm button is disabled and its label fades, while the safe answer stays live; no spinner,
since the log's changes are local and instant), failed (the sheet stays open and shows the failure
inside itself).

### Notices
- **Save failed** (`.naptap-save-alert`): a pale coral bar at the top of the shell (a dark rose
  bar at night) when a write fails. It is covered by a sheet, so a sheet says its own failure.
- **Recovered log**: the same bar, telling the parent that an unreadable save was cleared.
- **Assistant toast** (`.naptap-assistant-toast`): a dark pill above the tab bar that names what
  the assistant added, with **Desfazer**, for about eight seconds. It is the only toast in the app.

### Activity glyph and icons
`ui/activity-glyph.tsx`, `diaper-icons.tsx`. A lucide icon in a rounded tile tinted 26% with the
activity's colour. Fralda is drawn as a diaper, with pee and poop icons for its kinds. Custom
types use one of 36 icons, each with its own tone. **Use** the glyph wherever an entry or an
activity is named in a list, a header or a mark. **Don't** use an icon without its tile in a
list, or recolour a built-in.

### Sleep glyph and tag (Dia, Noite, Ativo)
`ui/activity-glyph.tsx` (`sleep` prop), `ui/sleep-tag.tsx`, `ui/sleep-kind.css`. A sleep entry's glyph and a 12px pill
beside its name. A nap is a lavender moon tagged **Dia**; the night a lunar-blue moon with a star
tagged **Noite**; a running sleep keeps its kind's icon in the brighter lavender, with a 7px dot at
the tile's corner that breathes (still under reduced motion), and is tagged **Ativo** alone. The
kind is the one the row's title reads: the parent's mark, or the start hour without one.
**Use** on Hoje's rows, Diário's blocks and live card, and the sleep logger's title. **Don't**
tag the Sono circle, or a block too short for two lines; Semana takes the colours only.

### Avatar
`today/today-header.tsx`, `.naptap-avatar`. A round glass button with the baby's initial in
Fraunces. It opens the baby sheet. **Use** it in the top row of Hoje and Dia.

### Event type swatches and icon grid
`event-type/event-type-screen.tsx`. A grid of round swatches (`naptap-color-*`, a still ring
when selected) and of icon tiles. **Use** them only on the event type page.

### Reminders (Lembretes)
`today/today-header.tsx`, `today/due-reminders-card.tsx`, `reminders/reminders-screen.tsx`,
`reminders/reminder-type-form.tsx`, `reminders/reminders.css`. A round bell button (`.naptap-avatar`)
in Hoje's top row beside the baby's avatar (only when `NEXT_PUBLIC_REMINDERS=1`) opens the Lembretes
page inside `EditFrame`. On Hoje, any active reminder whose time has already passed without a newer
entry or dismissal also appears in a glass **Lembretes** card (`.naptap-due-list`) directly above
the day's history list, with its activity glyph, how long ago it came due (`.naptap-due-ago`, in
whole minutes), and a one-tap dismiss button (`.naptap-due-dismiss`). The Lembretes page holds a
status card (`.naptap-reminders-status`) whose button (**Ligar notificações** primary when off;
**Desligar** secondary when on; omitted when blocked, unsupported, unavailable, or on an iPhone
Safari tab that needs installing) acts at once, plus the list of built-in and custom types
(`.naptap-reminders-open`). Tapping a type opens its form: a "Depois do último" `SwitchRow` with
the 0–48h `DurationRow`, up to four 24-hour daily times on the time drum (with **Adicionar hora**
disabled under a note at four), and **Guardar** in the dock. **Don't** use a switch for turning
push notifications on or off (it triggers the OS permission prompt immediately), or duplicate
reminders on Conta, a logger page, or the event-type page.
States: checking, off (first-time and with rules set), on (empty and with rules), busy, blocked,
iPhone needs-install, unsupported, unavailable, browser toggle failure, server sync failures
(`failed`/`unavailable` with **Tentar de novo**, `full` and `busy` without retry), duration out
of range, duplicate times, 4-time cap, type removed elsewhere (`GonePage`), due card on Hoje
(dismissed hides the card row until the next due instant, while the orb bell stays red until a newer entry is logged).

## Motion

Motion tells the parent that something happened and where it went. It never decorates. Every
value comes from `tokens.css` (durations, easings) or `src/motion/springs.ts` (springs).

| Pattern | Value | Where |
| --- | --- | --- |
| Enter a page or sheet | `--naptap-duration-320`, `--naptap-ease-out` | `.naptap-sheet-in` slides 16% from the right and fades; `.naptap-fade-in` rises 8px. |
| Leave a page | `--naptap-duration-200`, `--naptap-ease-in` | `.naptap-sheet-out`. `SHEET_EXIT_MS` in `src/motion/timing.ts` unmounts the page when it ends (a guard keeps the two equal). |
| State change | 140–200ms, `ease` or `--naptap-ease-out-expo` | Wheel digits, the switch knob, a time chip's fill, week chip fades. |
| Drum opens | `--naptap-duration-280`, `--naptap-ease-out-expo` | The time wheels open under their row. |
| Rows rise | `--naptap-duration-400`, staggered `--naptap-stagger-step` (40ms), at most 8 rows | Semana's day strips. |
| Marks draw | `--naptap-duration-450`, `--naptap-ease-out` | Bars and marks on a day strip. |
| Running breath | 1.7–2.5s, `ease-in-out`, infinite | A running circle's ring (2.2s), a running log button (1.7s, 2.5s at night), the now line (2.4s), an open sleep on the arc (2s) and strip (1.8s). |
| Tap | springs `tap` → `release` | `LogButton` squashes to scaleX 1.06 / scaleY 0.88 (1.03 / 0.94 at night) and springs back. |
| Play ↔ stop | spring `morph` | The timer glyph morphs between play and stop. |
| Saved | spring `pop` | The check that flashes on a log button. |

**Day springs** are underdamped (ζ ≈ 0.43–0.47): one visible bounce, then still. **Night
springs** damp to ζ ≈ 0.63–0.71 with a smaller squash, so the same tap is calmer for half-asleep
use. All of them settle in about 150–350ms.

### Named Rules

**The Reduced Motion Rule.** Under `prefers-reduced-motion: reduce`, every animation and transition
is removed (`animation: none`), and springs become instant (`INSTANT`). Nothing moves; every state
still shows.

**The Box Stays Put Rule.** A squash is a transform on `.log-press-visual`. The button's own box
never moves, so a second tap still lands.

**The One Instrument Rule.** New motion imports a spring from `springs.ts` or a token from
`tokens.css`. Don't invent a new duration or curve inline.

## Flows

The patterns every feature follows. `/design` shows each one as a strip of frames.

### One-tap log
Tap a circle (Fralda's kind, Remédio's repeat, a side) → the row appears at the top of the list
at once → done. No toast, no undo, no "Registado". A wrong tap is fixed by opening the row and
using the trash or Guardar.

### Start and stop a timer
Tap **Sono** → the panel opens → **Dormir agora** → the circle's ring starts breathing, the
panel's button becomes **Acordou**, and a running row with seconds and a stop button appears in
the list. Stop from the panel (**Acordou**, **Parar**), from the row's stop button, or from the
edit page. A control that flips in place ignores a second tap within the tap window, so a double
tap's bounce cannot undo the first.

### Edit an entry
Tap a row → its logger page slides in → change a row (time wheels, a note, a side) → **Guardar**
(primary, in the dock) → the page slides out and the list shows the change. **Voltar** (the round
arrow) leaves. If a value is refused, an inline problem says why and the page stays open. A value
the parent left alone is saved exactly as stored.

### Leave with unsaved changes
Back with edits → the discard question (a sheet over a logger, or in place of the form on a
sheet) → **Descartar** leaves, **Guardar** saves, Back again closes the question.

### Remove something
Trash → the confirm sheet (keep or remove) → remove → the page closes. If the save fails, the
sheet and the entry stay, and the sheet shows the failure: a sheet takes `problem` as a required
prop, so one that can fail says where its failure shows.

### A sheet over the shell
While any sheet or logger is open, the tab bar hides (`visibility: hidden`), so focus and the
accessibility tree stay inside the sheet. Focus is trapped (`use-modal-focus.ts`), and Escape
or a tap on the backdrop goes back.

### Something came from outside (assistant entries)
The phone pulls proposed entries → adds them through the same save as a tap → the toast names
them, with **Desfazer** for about eight seconds. More than ten in one message wait on Conta for a
yes.

### A choice between two copies (cloud copy)
When the phone and the cloud copy disagree, the screen describes both sides, including every
kind of data each side holds, and the parent chooses. Each answer re-reads what it is about
under the lock before writing (AGENTS.md, Review rules).

## Do's and Don'ts

### Do:
- **Do** read `tokens.css` and open `/design` before building a screen, and build it from the
  components above.
- **Do** put the main action alone in the bottom dock, as the one `.naptap-button-primary`.
- **Do** check every new surface in all four skies, at 390px, with reduced motion and with more
  contrast (`pnpm run screenshots`).
- **Do** keep free-standing text at 13px or more (12px only packed into a small space), fields
  at 16px, and targets at 44px.
- **Do** say state with words and shapes (Acordou, a stop square, a ring). Colour comes on top.
- **Do** write copy in pt-PT and English together, through `t()` and `fill()`.

### Don't:
- **Don't** write a colour, a px font size, a radius, a padding, a shadow or a duration outside
  `tokens.css`. `src/guards/tokens.test.ts` will refuse it.
- **Don't** show a toast or an undo for a tap on this phone.
- **Don't** light up the night: no white fills, no glows beyond the moon, no bright primary.
- **Don't** add a countdown or an exact predicted minute.
- **Don't** put a shadow on glass, nest glass in glass, or open a centred modal.
- **Don't** use the browser's time picker on a Sky page, or AM/PM anywhere.
- **Don't** add a fifth tab, or show the tab bar under a sheet.

## Decisions log

- **2026-12-08 — Lembretes entry point in Hoje's header + due card above Hoje's history:** Moved Lembretes out of Conta to a bell icon button beside the baby's avatar on Hoje for one-tap access, and added a collapsible Lembretes glass card directly above Today's history list showing passed reminders with whole-minute elapsed time and one-tap dismiss.
- **2026-12-08 — Button instead of switch for phone notifications:** Turning notifications on opens the OS permission prompt immediately; NapTap's switch rule reserves switches for form settings saved with Guardar.
- **2026-12-08 — 0–48h hours-and-minutes `DurationRow` variant:** Reminders allow 15 minutes to 48 hours in whole minutes, so extending `DurationRow` with `maxHours={48}` and `seconds={false}` avoids a separate wheel component while keeping the existing 0–23h+seconds behaviour unchanged.
- **2026-12-08 — Per-type reminder form saves with Guardar in the dock:** Matches every other form in NapTap, supports Back-with-unsaved-changes discard confirmation, and surfaces domain refusals (duration range, duplicate times) inline under the offending card.
- **2026-12-08 — Corner bell badge on Hoje's activity circles:** Shows at a glance which activities will notify on this phone, appearing only when push notifications are on and that type has a reminder (white pill by day, dim moon badge at night so it obeys the Moonlight Rule), and turns red with a ringing bell once the reminder has come due without a newer log.
