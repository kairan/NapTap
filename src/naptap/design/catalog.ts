// The /design board's cards: what each reusable piece is called, when to reach for it, when not
// to, and where it lives. Developer documentation in English, not app copy (the app's words are
// in src/naptap/i18n.ts); `label` is the pt-PT name a parent sees, when the piece has one.
// DESIGN.md mirrors this list, so a card added here is a line added there.

export type DesignSection = "foundations" | "navigation" | "content" | "flows";

export type CatalogEntry = {
  id: string;
  section: DesignSection;
  name: string;
  label?: string;
  when: string;
  dont: string;
  source: readonly string[];
};

export const SECTION_TITLES: Record<DesignSection, string> = {
  foundations: "Foundations",
  navigation: "Navigation",
  content: "Content",
  flows: "Flows",
};

export const CATALOG = [
  // ---- Foundations ------------------------------------------------------------------------------
  {
    id: "skies",
    section: "foundations",
    name: "Skies",
    label: "Céu",
    when: "Every screen sits on one of four skies, chosen by the local clock (dawn 06:00, day 09:00, dusk 17:00, night 21:00) or pinned on Conta. Put `.sky.sky-<name>` on the root and let the sky's own rules restyle what is inside.",
    dont: "Paint a screen's own background or switch sky on app state: an open sleep does not turn the sky to night.",
    source: ["src/naptap/shell.css", "src/naptap/domain/appearance.ts", "src/naptap/tokens.css"],
  },
  {
    id: "colour",
    section: "foundations",
    name: "Colour roles",
    when: "Text, hairlines and glass are white at an alpha; night swaps white for moon and lavender. Each built-in activity has one colour, set as --c by `.naptap-kind-*`, and a custom type takes its swatch through --cc.",
    dont: "Reach into the Palette family when a role exists, or write a colour outside tokens.css (src/guards/tokens.test.ts refuses it).",
    source: ["src/naptap/tokens.css", "src/naptap/ui/ui.css"],
  },
  {
    id: "type",
    section: "foundations",
    name: "Type",
    when: "Geist carries the interface; Fraunces (--naptap-font-display, `.naptap-serif`) carries dates, big numbers and sheet titles that should feel written. Pick a size from --naptap-fs-*, a weight from --naptap-weight-*, and keep numbers that tick in tabular figures.",
    dont: "Set Fraunces on controls or body copy, or invent a size between two steps.",
    source: ["src/naptap/tokens.css", "src/app/layout.tsx"],
  },
  {
    id: "space",
    section: "foundations",
    name: "Space",
    when: "Padding, margin and gap come from --naptap-space-*. The rhythm is 4, 8, 12 and 16; the odd steps are optical fixes inside one component.",
    dont: "Use an odd step to lay out a new screen; use the rhythm.",
    source: ["src/naptap/tokens.css"],
  },
  {
    id: "radius",
    section: "foundations",
    name: "Radius",
    when: "Round for orbs and avatars, pill for chips and tabs, and a px step that grows with the box: 12 for chips, 16 for buttons, 22 for cards, 34 for sheets.",
    dont: "Round a small chip like a card or a sheet like a button.",
    source: ["src/naptap/tokens.css"],
  },
  {
    id: "depth",
    section: "foundations",
    name: "Depth",
    when: "The sky is the depth: surfaces are glass (`.naptap-glass`, --naptap-glass-filter), not lifted. Shadows are for what floats over the page (sheets, the + button, toasts); rings mark a running timer or a selection.",
    dont: "Add a drop shadow to a card or a list row.",
    source: ["src/naptap/tokens.css", "src/naptap/ui/ui.css"],
  },
  {
    id: "motion",
    section: "foundations",
    name: "Motion",
    when: "320 ms brings a page or sheet in, 200 ms takes it out, 140–280 ms is a state change, and the second-long durations are the slow breath of a running timer. Every animation stops under prefers-reduced-motion.",
    dont: "Animate to decorate, or ship an animation without its reduced-motion rule.",
    source: ["src/naptap/tokens.css", "src/naptap/shell.css", "src/motion/timing.ts"],
  },
  {
    id: "springs",
    section: "foundations",
    name: "Springs",
    when: "A tap squashes through LogButton with the springs in src/motion/springs.ts: playful by day, damped at night, instant with reduced motion. Use LogButton for any control that logs or flips a timer.",
    dont: "Write a new spring in a component; add a named one to springs.ts.",
    source: ["src/motion/springs.ts", "src/motion/log-button.tsx", "src/motion/prefs.tsx"],
  },
  {
    id: "focus",
    section: "foundations",
    name: "Focus ring",
    when: "Every control in the sky gets a 2px ring on :focus-visible: white by day, lavender at night, drawn by shell.css. Tab through the buttons in this card to see it.",
    dont: "Remove the outline or draw a ring of your own on one control.",
    source: ["src/naptap/shell.css"],
  },
  {
    id: "minimums",
    section: "foundations",
    name: "Minimum sizes",
    when: "Free-standing text is 13px at least; 12px is for a label packed into a small space (a pill or badge, a circle's label, a button's second line, a label on Dia's track or Semana's hour axis), and nothing is smaller. A field a parent types in is 16px or more, or iOS zooms on focus and strands the sheet. Targets are 44px.",
    dont: "Set a field below --naptap-fs-body or a free-standing label at 12px (src/guards/field-font.test.ts).",
    source: ["src/naptap/tokens.css", "src/guards/field-font.test.ts"],
  },

  // ---- Navigation -------------------------------------------------------------------------------
  {
    id: "tab-bar",
    section: "navigation",
    name: "Bottom navigation",
    label: "Hoje · Dia · Rotina · Conta",
    when: "The four tabs float over every screen; the current one is a white pill (`aria-current=\"page\"`). It hides while a logger is open and while a modal sheet covers the screen.",
    dont: "Add a fifth tab or put an action in the bar; a new place is a view inside a tab.",
    source: ["src/naptap/shell.tsx", "src/naptap/shell.css"],
  },
  {
    id: "view-switch",
    section: "navigation",
    name: "Day view switch",
    label: "Diário / Semana",
    when: "One small round button in Dia's top row flips between the day journal and the week. It is named and drawn for the view it opens, not the one shown.",
    dont: "Use a segmented control or tabs for two views of the same tab.",
    source: ["src/naptap/day/view-switch.tsx", "src/naptap/day/day.css"],
  },
  {
    id: "logger-header",
    section: "navigation",
    name: "Logger header",
    label: "Voltar · Remover",
    when: "A logger page has a round back arrow at the top left and, for an entry that exists, a round trash at the right. Back asks before it drops unsaved changes.",
    dont: "Put Voltar in the dock or a text Cancel in the header.",
    source: ["src/naptap/logger/edit-frame.tsx", "src/naptap/logger/logger.css"],
  },
  {
    id: "dock",
    section: "navigation",
    name: "Logger dock",
    label: "Guardar",
    when: "The bottom of a logger page holds the page's main actions and Guardar with its check, where one thumb reaches them. The problem line sits above them when a save is refused. A muted note above a control says why it is off (another timer of its kind runs); when the entry was removed elsewhere, the dock holds only the problem and Voltar leaves.",
    dont: "Scroll the dock with the form or put more than one primary action in it.",
    source: ["src/naptap/logger/edit-frame.tsx", "src/naptap/logger/logger.css"],
  },
  {
    id: "day-picker",
    section: "navigation",
    name: "Day picker",
    label: "Dia",
    when: "Dia's strip of day chips picks the day the journal shows: the chosen one is `aria-pressed` and white, and a bar under the number is that day's sleep. Semana picks with the phone's own date field instead.",
    dont: "Page days with arrows or a custom calendar.",
    source: ["src/naptap/day/journal-week.tsx", "src/naptap/day/timeline-screen.tsx"],
  },

  // ---- Content ----------------------------------------------------------------------------------
  {
    id: "button",
    section: "content",
    name: "Button",
    when: "`.naptap-button` is the secondary glass action; `.naptap-button-primary` is the one main action of a panel, dock or sheet. A running timer's button carries the stop disc (LogButton `glyph=\"stop\" running`).",
    dont: "Put two primaries side by side, or style a button through a bare class (name the element: `button.naptap-x`).",
    source: ["src/naptap/shell.css", "src/naptap/ui/ui.css", "src/motion/log-button.tsx"],
  },
  {
    id: "choice",
    section: "content",
    name: "Choice chips",
    label: "Sesta / Sono noturno",
    when: "Two or three chips where exactly one is picked: the picked one is `aria-pressed=\"true\"` and turns white (lavender at night). Use them inside a form row.",
    dont: "Use them for an action; a chip only picks.",
    source: ["src/naptap/logger/sleep-kind-row.tsx", "src/naptap/logger/logger.css"],
  },
  {
    id: "side",
    section: "content",
    name: "Side and choice buttons",
    label: "Retomar E · Retomar D · Molhada",
    when: "Full-size buttons in a logger dock that pick and act at once: the running side is `.is-on`, a picked condition `aria-pressed`. Both flip in place, so they ignore a second tap inside the tap window.",
    dont: "Use them in a panel on Hoje; panels use plain buttons.",
    source: ["src/naptap/logger/breast-form.tsx", "src/naptap/logger/instant-form.tsx", "src/naptap/shell.css"],
  },
  {
    id: "icon-button",
    section: "content",
    name: "Icon buttons",
    when: "44px round buttons for back, trash, the view switch and the baby's avatar. Each has an aria-label naming what it does.",
    dont: "Use an icon button for an action a parent has to guess; give it words.",
    source: ["src/naptap/logger/edit-frame.tsx", "src/naptap/day/view-switch.tsx", "src/naptap/today/today-header.tsx"],
  },
  {
    id: "orb",
    section: "content",
    name: "Activity circle",
    label: "Sono, Amamentação, Fralda, Remédio, Saúde",
    when: "The row on Hoje that logs with one tap or opens a panel under it. A running timer's circle breathes with a ring (`data-running`); a custom type takes its colour; Novo tipo ends the row.",
    dont: "Add a toast after a circle logs: the new row in the list is the confirmation.",
    source: ["src/naptap/today/quick-orbs.tsx", "src/naptap/today/today.css"],
  },
  {
    id: "panel",
    section: "content",
    name: "Quick panel",
    when: "The glass panel under the circles: what happened last, the main action as one primary button, and Mais detalhes for the full logger. Timer panels stay open after a tap; instant panels fold once they log.",
    dont: "Put more than one primary or a form field in a panel; fields belong to the logger.",
    source: ["src/naptap/today/sleep-panel.tsx", "src/naptap/today/breast-panel.tsx", "src/naptap/today/instant-panels.tsx", "src/naptap/today/custom-panel.tsx"],
  },
  {
    id: "recent",
    section: "content",
    name: "Recent list",
    when: "Today's rows, newest first: an instant shows its time, a timed row its span, and a running timer counts seconds with a round stop button. A tap on a row opens its logger.",
    dont: "Add swipe actions or inline editing to a row.",
    source: ["src/naptap/today/recent-list.tsx", "src/naptap/today/recent-items.ts"],
  },
  {
    id: "state",
    section: "content",
    name: "Sky arc and state",
    when: "Hoje's arc draws the day's sleeps and the sun at now, with the wake-window band ahead of it; inside it, the state word and the big minutes; under the horizon, the next sleep window. It only informs.",
    dont: "Put a logging button in the state, or a countdown.",
    source: ["src/naptap/today/sky-arc.tsx", "src/naptap/today/sun-path.tsx", "src/naptap/today/labels.ts"],
  },
  {
    id: "live",
    section: "content",
    name: "Live card",
    when: "On Dia, one card per timer running today (a feed, a sleep, or both), with its seconds and a stop button that ends it.",
    dont: "Show a live card on a day that is not today.",
    source: ["src/naptap/day/live-cards.tsx", "src/naptap/day/live-sessions.ts"],
  },
  {
    id: "summary",
    section: "content",
    name: "Day summary",
    when: "The figures over Diário: the day's sleep, naps, Sono noturno, feeds and diapers, each with its activity dot. Three on the first row, two on the second.",
    dont: "Add a chart or a goal; figures only.",
    source: ["src/naptap/day/day-summary.tsx", "src/naptap/day/day.css"],
  },
  {
    id: "filter-chip",
    section: "content",
    name: "Timeline filter chip",
    when: "Semana's row of chips narrows the strips to one kind; the others fade (`is-dim`) and the picked one is `aria-pressed`. A second tap clears it.",
    dont: "Allow several filters at once.",
    source: ["src/naptap/day/timeline-screen.tsx", "src/naptap/day/day.css"],
  },
  {
    id: "glyph",
    section: "content",
    name: "Activity glyph",
    when: "The icon of a built-in activity or a custom type, on its tone: in circles, rows, cards and the logger hero. Fralda is drawn by hand; the rest are Lucide.",
    dont: "Use another icon for a built-in, or a Lucide icon outside the event-type list for a custom type.",
    source: ["src/naptap/ui/activity-glyph.tsx", "src/naptap/ui/diaper-icons.tsx"],
  },
  {
    id: "event-colour",
    section: "content",
    name: "Event type colours and icons",
    when: "A parent picks a custom type's colour from 60 swatches (white and five neutrals, then each hue light, base and deep) and its icon from 36, each in its own tone. `.naptap-color-<name>` sets --cc.",
    dont: "Offer a colour darker than the deep step: the colour is the icon, drawn on dark glass.",
    source: ["src/naptap/event-type/event-type-screen.tsx", "src/naptap/ui/event-color.ts", "src/naptap/domain/types.ts"],
  },
  {
    id: "rows",
    section: "content",
    name: "Form rows",
    when: "A logger's fields are rows in a glass card: label left, value right. Times and lengths are chips that open wheels under the row; a worked-out time is plain text; the note is a textarea with its counter.",
    dont: "Use the browser's time picker, or put a field outside a card.",
    source: ["src/naptap/logger/rows.tsx", "src/naptap/logger/measure-row.tsx", "src/naptap/ui/ui.css"],
  },
  {
    id: "wheels",
    section: "content",
    name: "Time wheels",
    when: "24-hour wheels that scroll, snap and wrap, with the pick in a soft band; durations use hours, minutes and seconds. One drum open at a time.",
    dont: "Show AM/PM or open two drums at once.",
    source: ["src/naptap/logger/drum.tsx", "src/naptap/logger/wheel-loop.ts", "src/naptap/logger/logger.css"],
  },
  {
    id: "switch",
    section: "content",
    name: "Switch",
    label: "Montante · Temporizador",
    when: "An on/off setting inside a form card, as a whole row with `role=\"switch\"` and `aria-checked`.",
    dont: "Use a switch for something that acts at once; it is a setting saved with Guardar.",
    source: ["src/naptap/event-type/event-type-screen.tsx", "src/naptap/event-type/event-type.css"],
  },
  {
    id: "notes",
    section: "content",
    name: "Form notices",
    when: "The problem line above the dock says why Guardar did not save (role=\"alert\"), or sits under the row that was typed wrong (a Pausa longer than the sleep, or one that ends a feed after now); the overlap note under a sleep's times only tells and never blocks.",
    dont: "Close the page after a refused save, or block a save the domain allows.",
    source: ["src/naptap/logger/edit-frame.tsx", "src/naptap/logger/sleep-form.tsx", "src/naptap/logger/breast-form.tsx", "src/naptap/logger/sleep-overlap-note.tsx", "src/naptap/logger/use-form-problem.ts"],
  },
  {
    id: "confirm",
    section: "content",
    name: "Confirm sheet",
    when: "A bottom sheet that asks before something that cannot be undone. The first button is the safe answer and takes focus; Escape and a tap on the dim answer no.",
    dont: "Use the browser's confirm(), or ask before an action that can be undone.",
    source: ["src/naptap/ui/confirm-sheet.tsx", "src/naptap/logger/edit-frame.tsx", "src/naptap/ui/ui.css"],
  },
  {
    id: "discard",
    section: "content",
    name: "Discard question",
    label: "Alterações por guardar",
    when: "Inside a sheet, the question takes the form's place when a parent leaves with unsaved changes; on a logger page it is a confirm sheet. Descartar or Guardar.",
    dont: "Ask when nothing changed, or stack a second sheet over the first.",
    source: ["src/naptap/ui/discard-question.tsx", "src/naptap/logger/logger-close.ts"],
  },
  {
    id: "picker",
    section: "content",
    name: "Picker sheet",
    when: "A bottom sheet of choices (an event type's icon or colour); a tap on a choice is the answer and closes it.",
    dont: "Put a Guardar in a picker sheet.",
    source: ["src/naptap/ui/picker-sheet.tsx"],
  },
  {
    id: "save-alert",
    section: "content",
    name: "Save-failed notice",
    when: "A band at the top of the shell when a write to this phone failed; the change was not applied. It stays live while a sheet is open.",
    dont: "Use it inside a sheet: a sheet says its own failure.",
    source: ["src/naptap/shell.tsx", "src/naptap/shell.css"],
  },
  {
    id: "toast",
    section: "content",
    name: "Assistant toast",
    label: "Desfazer",
    when: "The one toast in the app: it names rows the assistant added, which did not come from a tap on this phone, and offers Desfazer for about eight seconds.",
    dont: "Show a toast for a parent's own tap.",
    source: ["src/inbox/assistant-inbox.tsx", "src/naptap/account/account.css"],
  },
  {
    id: "empty",
    section: "content",
    name: "Empty states",
    when: "An empty log keeps every screen's shape: the circles, an empty list with Ver o dia todo, a quiet state word. Nothing invites a first entry beyond the circles themselves.",
    dont: "Add an illustration or an onboarding card.",
    source: ["src/naptap/today/today-screen.tsx", "src/naptap/day/day-screen.tsx"],
  },
  {
    id: "avatar",
    section: "content",
    name: "Avatar",
    when: "The baby's initial in a round glass button at the top right of Hoje and Dia; it opens the baby sheet. A dot stands in until the baby has a name.",
    dont: "Use a photo or an account icon.",
    source: ["src/naptap/today/today-header.tsx", "src/naptap/day/day-header.tsx"],
  },
  {
    id: "sky-picker",
    section: "content",
    name: "Sky picker",
    label: "Céu",
    when: "Conta's choice of sky: by the hour (the default) or one pinned sky, each with its gradient swatch; the picked option is `aria-pressed`. The language choice uses the same option.",
    dont: "Offer a light theme; the skies are the theme.",
    source: ["src/naptap/account/account-screen.tsx", "src/naptap/account/account.css"],
  },

  // ---- Flows ------------------------------------------------------------------------------------
  {
    id: "flow-one-tap",
    section: "flows",
    name: "One-tap log",
    when: "Fralda opens its panel, a condition logs and folds it, and the new row at the top of the list is the confirmation. Medicine and health repeat the last one the same way.",
    dont: "Add a Registado toast or a Desfazer: a wrong tap is fixed from the row's logger.",
    source: ["src/naptap/today/use-quick-panels.ts", "src/naptap/domain/quick-log.ts"],
  },
  {
    id: "flow-timer",
    section: "flows",
    name: "Start and stop a timer",
    when: "Sono's panel starts the sleep and stays open; the circle rings, the list gains a running row with a stop button, and either Acordou or that button ends it.",
    dont: "Close the panel after Dormir agora; its next step is right there.",
    source: ["src/naptap/today/sleep-panel.tsx", "src/naptap/today/recent-list.tsx"],
  },
  {
    id: "flow-edit",
    section: "flows",
    name: "Edit an entry",
    when: "A tap on a row opens its logger page; Guardar saves and slides it away, Voltar leaves. A save the phone could not write keeps the page open with its own message above the dock.",
    dont: "Close the page before the write succeeded.",
    source: ["src/naptap/logger/edit-entry-screen.tsx", "src/naptap/logger/edit-frame.tsx"],
  },
  {
    id: "flow-discard",
    section: "flows",
    name: "Leave with unsaved changes",
    when: "Voltar on a changed form asks first (Alterações por guardar): Descartar leaves, Guardar saves and leaves, and Voltar again goes back to the form.",
    dont: "Ask on a form nobody changed.",
    source: ["src/naptap/logger/edit-frame.tsx", "src/naptap/logger/logger-close.ts", "src/naptap/ui/discard-question.tsx"],
  },
  {
    id: "flow-sheet",
    section: "flows",
    name: "A sheet over the shell",
    when: "A modal sheet (Dia's +, a confirm) covers the tab bar: the bar hides and leaves the tab order, and focus stays in the sheet until it closes.",
    dont: "Let the tab bar show over a scrim.",
    source: ["src/naptap/shell.css", "src/naptap/ui/use-modal-focus.ts", "src/naptap/day/add-sheet.tsx"],
  },
] as const satisfies readonly CatalogEntry[];

export type CatalogId = (typeof CATALOG)[number]["id"];

export function catalogEntry(id: CatalogId): CatalogEntry {
  const entry = CATALOG.find((item) => item.id === id);
  if (!entry) throw new Error(`No catalog entry ${id}`);
  return entry;
}
