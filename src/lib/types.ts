export type SleepKind = "nap" | "night";

export type BreastSide = "left" | "right" | "both";

export type AmountUnit = "ml" | "oz" | "other";

export type SleepEntry = {
  id: string;
  kind: "sleep";
  startedAt: string;
  endedAt: string | null;
  sleepKind: SleepKind;
  note: string;
};

export type BreastEntry = {
  id: string;
  kind: "breast";
  side: BreastSide;
  startedAt: string;
  endedAt: string | null;
  note: string;
};

export type BottleEntry = {
  id: string;
  kind: "bottle";
  feedType: string;
  amount: number | null;
  unit: AmountUnit;
  startedAt: string;
  endedAt: string | null;
  note: string;
};

export type SolidEntry = {
  id: string;
  kind: "solid";
  feedType: string;
  amount: number | null;
  unit: AmountUnit;
  at: string;
  note: string;
};

export type Entry = SleepEntry | BreastEntry | BottleEntry | SolidEntry;

export type Baby = {
  name: string;
  birthDate: string | null;
};

export type Store = {
  baby: Baby;
  entries: Entry[];
};

export type EditForm = {
  sleepKind: SleepKind;
  side: BreastSide;
  startedLocal: string;
  endedLocal: string;
  feedType: string;
  amount: string;
  unit: AmountUnit;
  whenLocal: string;
  note: string;
};
