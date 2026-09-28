export type Locale = "pt" | "en";
export type Side = "left" | "right";
export type ActivityKind = "sleep" | "breast" | "medicine" | "diaper" | "health";
export type DiaperCondition = "wet" | "dirty" | "both";
export type DoseUnit = "drops" | "ml";

export type BabyProfile = {
  name: string;
  birthDate: string | null;
};

export type SleepEntry = {
  id: string;
  kind: "sleep";
  startedAt: string;
  endedAt: string | null;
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

export type DaybookEntry =
  | SleepEntry
  | BreastEntry
  | MedicineEntry
  | DiaperEntry
  | HealthEntry;

export type DaybookState = {
  locale: Locale;
  baby: BabyProfile;
  entries: DaybookEntry[];
};
