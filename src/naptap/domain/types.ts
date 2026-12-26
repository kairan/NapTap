import type { Reminder } from "./reminders.ts";
import type { RoutineAdjustment } from "./routine.ts";
export type Locale = "pt" | "en";

// "auto" follows the clock; the others pin one sky on /sky.
export const SKY_THEMES = ["auto", "dawn", "day", "dusk", "night"] as const;
export type SkyTheme = (typeof SKY_THEMES)[number];
export const SIDES = ["left", "right"] as const;
export type Side = (typeof SIDES)[number];
export type ActivityKind = "sleep" | "breast" | "medicine" | "diaper" | "health";
export const DIAPER_CONDITIONS = ["wet", "dirty", "both"] as const;
export type DiaperCondition = (typeof DIAPER_CONDITIONS)[number];
export const DOSE_UNITS = ["drops", "ml"] as const;
export type DoseUnit = (typeof DOSE_UNITS)[number];

/** Whether `value` is one of `values`: the storage and inbox parsers read each union through its list. */
export function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

export const EVENT_ICONS = [
  "bottle",
  "bath",
  "baby",
  "solids",
  "star",
  "spark",
  "weight",
  "height",
  "vaccine",
  "doctor",
  "walk",
  "sun",
  "play",
  "book",
  "nails",
  "car",
  "clothes",
  "toy",
  "apple",
  "carrot",
  "water",
  "cake",
  "music",
  "camera",
  "park",
  "swim",
  "trophy",
  "art",
  "smile",
  "cry",
  "bandage",
  "hospital",
  "house",
  "visit",
  "plane",
  "toothbrush",
] as const;
export type EventIcon = (typeof EVENT_ICONS)[number];

export function isEventIcon(value: unknown): value is EventIcon {
  return typeof value === "string" && (EVENT_ICONS as readonly string[]).includes(value);
}

/**
 * The colours a parent can give an event type: white and a few soft neutrals, then each hue
 * around the wheel in a light, a mid and a deep shade. Nothing darker: the colour is the icon
 * itself, drawn on dark glass. 60 in all, ten rows of six. "white" is the default and is never stored.
 */
export const EVENT_COLORS = [
  "white",
  "pearl",
  "sand",
  "stone",
  "silver",
  "slate",
  "raspberry-light",
  "raspberry",
  "raspberry-deep",
  "red-light",
  "red",
  "red-deep",
  "coral-light",
  "coral",
  "coral-deep",
  "orange-light",
  "orange",
  "orange-deep",
  "amber-light",
  "amber",
  "amber-deep",
  "yellow-light",
  "yellow",
  "yellow-deep",
  "lime-light",
  "lime",
  "lime-deep",
  "green-light",
  "green",
  "green-deep",
  "emerald-light",
  "emerald",
  "emerald-deep",
  "mint-light",
  "mint",
  "mint-deep",
  "turquoise-light",
  "turquoise",
  "turquoise-deep",
  "cyan-light",
  "cyan",
  "cyan-deep",
  "sky-light",
  "sky",
  "sky-deep",
  "blue-light",
  "blue",
  "blue-deep",
  "indigo-light",
  "indigo",
  "indigo-deep",
  "violet-light",
  "violet",
  "violet-deep",
  "purple-light",
  "purple",
  "purple-deep",
  "magenta-light",
  "magenta",
  "magenta-deep",
] as const;
export type EventColor = (typeof EVENT_COLORS)[number];

export function isEventColor(value: unknown): value is EventColor {
  return typeof value === "string" && (EVENT_COLORS as readonly string[]).includes(value);
}

/** The units an event type's amount (Montante) can be logged in, chosen on each entry. */
export const AMOUNT_UNITS = [
  "g",
  "mg",
  "kg",
  "oz",
  "ml",
  "floz",
  "drops",
  "pieces",
  "tsp",
  "tbsp",
  "cm",
] as const;
export type AmountUnit = (typeof AMOUNT_UNITS)[number];

export function isAmountUnit(value: unknown): value is AmountUnit {
  return typeof value === "string" && (AMOUNT_UNITS as readonly string[]).includes(value);
}

/** An amount logged on a custom entry: above 0, up to 10 000, at most two decimals. */
export type Measure = { value: number; unit: AmountUnit };

export type BabyProfile = {
  name: string;
  birthDate: string | null;
};

/** A nap (Soneca) or the night's sleep (Sono noturno). */
export type SleepKind = "nap" | "night";

export type SleepEntry = {
  id: string;
  kind: "sleep";
  startedAt: string;
  endedAt: string | null;
  /** Time inside start..end the baby was not asleep, from stopping and resuming. */
  pausedMs?: number;
  /**
   * Every new sleep has it: the parent's pick, or what the day says (`newSleepKind`). Absent on
   * sleeps logged before that, where the start hour decides (`sleepKindOf`), so past days keep
   * their totals.
   */
  sleepKind?: SleepKind;
  note: string;
};

export type SideRun = {
  side: Side;
  startedAt: string;
  endedAt: string | null;
};

export type BreastEntry = {
  id: string;
  kind: "breast";
  startedAt: string;
  endedAt: string | null;
  runs: SideRun[];
  note: string;
};

export type MedicineEntry = {
  id: string;
  kind: "medicine";
  at: string;
  name: string;
  amount: number;
  unit: DoseUnit;
  note: string;
};

export type DiaperEntry = {
  id: string;
  kind: "diaper";
  at: string;
  condition: DiaperCondition;
  note: string;
};

export type HealthEntry = {
  id: string;
  kind: "health";
  at: string;
  title: string;
  note: string;
};

export type EventType = {
  id: string;
  name: string;
  icon: EventIcon;
  /** Absent means white, the colour every type had before colours could be chosen. */
  color?: Exclude<EventColor, "white">;
  /** Present and true when each entry of this type can carry an amount (Montante). */
  amount?: true;
  timed: boolean;
};

export type CustomEntry =
  | {
      id: string;
      kind: "custom";
      mode: "instant";
      typeId: string;
      at: string;
      amount?: Measure;
      note: string;
    }
  | {
      id: string;
      kind: "custom";
      mode: "timer";
      typeId: string;
      startedAt: string;
      endedAt: string | null;
      amount?: Measure;
      note: string;
    };

export type LogEntry =
  | SleepEntry
  | BreastEntry
  | MedicineEntry
  | DiaperEntry
  | HealthEntry
  | CustomEntry;

export type LogState = {
  locale: Locale;
  skyTheme: SkyTheme;
  baby: BabyProfile;
  /** The parent's changes to the sleep routine reference. In the cloud copy (ADR 0010). */
  routine: RoutineAdjustment[];
  /** Reminders per type (ADR 0012). On this phone only: the cloud copy does not carry them. */
  reminders: Reminder[];
  eventTypes: EventType[];
  entries: LogEntry[];
};
