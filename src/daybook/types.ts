export type Locale = "pt" | "en";

// "auto" follows the clock; the others pin one sky on /sky.
export const SKY_THEMES = ["auto", "dawn", "day", "dusk", "night"] as const;
export type SkyTheme = (typeof SKY_THEMES)[number];
export type Side = "left" | "right";
export type ActivityKind = "sleep" | "breast" | "medicine" | "diaper" | "health";
export type DiaperCondition = "wet" | "dirty" | "both";
export type DoseUnit = "drops" | "ml";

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

export type BabyProfile = {
  name: string;
  birthDate: string | null;
};

export type SleepEntry = {
  id: string;
  kind: "sleep";
  startedAt: string;
  endedAt: string | null;
  /** Time inside start..end the baby was not asleep, from stopping and resuming. */
  pausedMs?: number;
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
  timed: boolean;
};

export type CustomEntry =
  | {
      id: string;
      kind: "custom";
      mode: "instant";
      typeId: string;
      at: string;
      note: string;
    }
  | {
      id: string;
      kind: "custom";
      mode: "timer";
      typeId: string;
      startedAt: string;
      endedAt: string | null;
      note: string;
    };

export type DaybookEntry =
  | SleepEntry
  | BreastEntry
  | MedicineEntry
  | DiaperEntry
  | HealthEntry
  | CustomEntry;

export type DaybookState = {
  locale: Locale;
  skyTheme: SkyTheme;
  baby: BabyProfile;
  eventTypes: EventType[];
  entries: DaybookEntry[];
};
