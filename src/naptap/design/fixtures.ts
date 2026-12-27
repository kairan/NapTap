import { startOfDay } from "@/naptap/domain/time.ts";
import { dayJournal, type DayJournal } from "@/naptap/domain/journal-layout.ts";
import { nowState, type NowState } from "@/naptap/domain/now-state.ts";
import { sampleState } from "@/naptap/domain/sample.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import type { EventType, LogEntry, LogState, Locale, SkyTheme } from "@/naptap/domain/types.ts";
import { homeRows } from "@/naptap/domain/view.ts";
import { nextSleep, wakeBandMinutes, wakeWindowHint, type NextSleep, type WakeWindowHint } from "@/naptap/domain/wake-window.ts";
import { recentItems, type RecentItem } from "@/naptap/today/recent-items.ts";
import { bedtime, type Bedtime } from "@/naptap/domain/bedtime.ts";
import { dayPlan } from "@/naptap/domain/day-plan.ts";
import { routineFor } from "@/naptap/domain/routine.ts";
import { nextSleepLine } from "@/naptap/today/labels.ts";
import { napAllowance, napTotal, type NapAllowance } from "@/naptap/domain/nap-total.ts";

// The board's one clock: Monday 28 September 2026 at 18:04, local time, the Isaac sample day
// (src/naptap/domain/sample.ts). Every fixture reads it, so the board is the same at every load.
export const DESIGN_NOW = new Date(2026, 8, 28, 18, 4, 0);
export const DESIGN_NOW_MS = DESIGN_NOW.getTime();

const at = (hour: number, minute: number) => new Date(2026, 8, 28, hour, minute, 0).toISOString();

export const DESIGN_TYPES: EventType[] = [
  { id: "design-bottle", name: "Biberão", icon: "bottle", color: "sky", amount: true, timed: false },
  { id: "design-bath", name: "Banho", icon: "bath", color: "turquoise", timed: true },
  { id: "design-walk", name: "Passeio", icon: "walk", timed: true },
];

const EXTRA_ENTRIES: LogEntry[] = [
  { id: "design-diaper-1640", kind: "diaper", at: at(16, 40), condition: "both", note: "" },
  {
    id: "design-bottle-1530",
    kind: "custom",
    mode: "instant",
    typeId: "design-bottle",
    at: at(15, 30),
    amount: { value: 120, unit: "ml" },
    note: "",
  },
  {
    id: "design-bath-1710",
    kind: "custom",
    mode: "timer",
    typeId: "design-bath",
    startedAt: at(17, 10),
    endedAt: at(17, 25),
    note: "",
  },
];

export type DesignScenario = "idle" | "sleeping" | "feeding" | "feed-paused" | "timer" | "empty";

/** The sample day with three event types and a few more rows, in one of five moments, or nothing. */
export function designState(scenario: DesignScenario = "idle", locale: Locale = "pt", skyTheme: SkyTheme = "auto"): LogState {
  if (scenario === "empty") return { ...emptyState(), locale, skyTheme };
  const base = sampleState();
  const entries = [...base.entries, ...EXTRA_ENTRIES];
  if (scenario === "sleeping") {
    entries.push({ id: "design-sleep-open", kind: "sleep", startedAt: at(17, 58), endedAt: null, note: "" });
  }
  if (scenario === "feeding") {
    entries.push({
      id: "design-breast-open",
      kind: "breast",
      startedAt: at(17, 59),
      endedAt: null,
      note: "",
      runs: [{ side: "left", startedAt: at(17, 59), endedAt: null }],
    });
  }
  if (scenario === "feed-paused") {
    entries.push({
      id: "design-breast-open",
      kind: "breast",
      startedAt: at(17, 57),
      endedAt: null,
      note: "",
      runs: [{ side: "left", startedAt: at(17, 57), endedAt: at(18, 1) }],
    });
  }
  if (scenario === "timer") {
    entries.push({
      id: "design-walk-open",
      kind: "custom",
      mode: "timer",
      typeId: "design-walk",
      startedAt: at(17, 45),
      endedAt: null,
      note: "",
    });
  }
  return { ...base, locale, skyTheme, eventTypes: DESIGN_TYPES, entries };
}

/** What Hoje derives from a log, the same way today-screen.tsx does, for one fixed instant. */
export type TodayView = {
  journal: DayJournal;
  state: NowState;
  hint: WakeWindowHint;
  wakeBand: { startMinute: number; endMinute: number } | null;
  nextSleep: NextSleep | null;
  recent: RecentItem[];
  naps: { count: number; ms: number };
  allowance: NapAllowance | null;
  /** Null while Plano de hoje stands in place of the cards. */
  bedtime: Bedtime | null;
};

export function todayView(store: LogState, now: Date = DESIGN_NOW): TodayView {
  const today = startOfDay(now);
  const journal = dayJournal(store.entries, today, now);
  const state = nowState(store.entries, now);
  const hint = wakeWindowHint(store.entries, store.baby.birthDate, now, store.routine);
  const awake = hint.kind === "hint" && state.kind === "awake";
  const wakeBand = awake ? wakeBandMinutes(Date.parse(state.since), hint, today.getTime()) : null;
  const rowValues = new Map(
    homeRows(store.entries, today, now, store.locale, store.eventTypes).map((row) => [row.id, row.valueLabel]),
  );
  const recent = recentItems(store, journal, today, now, store.locale, rowValues);
  const naps = napTotal(store.entries, today, now);
  const routine = routineFor(store.baby.birthDate, store.routine, now);
  const plan = routine && dayPlan(store.entries, routine, now);
  return {
    journal,
    state,
    hint,
    wakeBand,
    nextSleep: nextSleepLine(awake ? nextSleep(Date.parse(state.since), hint) : null, plan),
    recent,
    naps,
    allowance: napAllowance(naps.ms, store.baby.birthDate, store.routine, now),
    bedtime: bedtime(store.entries, plan, now),
  };
}
