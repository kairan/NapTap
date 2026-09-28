import type { BreastEntry, DaybookState, Side, SleepEntry } from "./types.ts";

export const SAMPLE_SEED = "isaac-2026-09-28";

function localIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0,
): string {
  return new Date(year, month - 1, day, hour, minute, second).toISOString();
}

function sleep(
  id: string,
  start: string,
  end: string,
): SleepEntry {
  return { id, kind: "sleep", startedAt: start, endedAt: end, note: "" };
}

function breast(
  id: string,
  side: Side,
  start: string,
  end: string,
  runEnd = end,
): BreastEntry {
  return {
    id,
    kind: "breast",
    startedAt: start,
    endedAt: end,
    note: "",
    runs: [{ side, startedAt: start, endedAt: runEnd }],
  };
}

export function sampleState(): DaybookState {
  return {
    locale: "pt",
    baby: { name: "Isaac", birthDate: "2026-04-22" },
    entries: [
      sleep(
        "sample-sleep-night",
        localIso(2026, 9, 27, 19, 48, 40),
        localIso(2026, 9, 28, 2, 44, 10),
      ),
      breast(
        "sample-breast-0246",
        "left",
        localIso(2026, 9, 28, 2, 46),
        localIso(2026, 9, 28, 2, 56),
      ),
      sleep(
        "sample-sleep-0304",
        localIso(2026, 9, 28, 3, 4),
        localIso(2026, 9, 28, 5, 8),
      ),
      breast(
        "sample-breast-0510",
        "right",
        localIso(2026, 9, 28, 5, 10, 9),
        localIso(2026, 9, 28, 5, 20),
      ),
      sleep(
        "sample-sleep-0523",
        localIso(2026, 9, 28, 5, 23, 40),
        localIso(2026, 9, 28, 6, 58, 10),
      ),
      breast(
        "sample-breast-0716",
        "left",
        localIso(2026, 9, 28, 7, 16),
        localIso(2026, 9, 28, 7, 24, 33),
      ),
      sleep(
        "sample-sleep-0847",
        localIso(2026, 9, 28, 8, 47, 31),
        localIso(2026, 9, 28, 9, 14),
      ),
      breast(
        "sample-breast-0926",
        "right",
        localIso(2026, 9, 28, 9, 26, 3),
        localIso(2026, 9, 28, 9, 34),
      ),
      breast(
        "sample-breast-1112",
        "left",
        localIso(2026, 9, 28, 11, 12),
        localIso(2026, 9, 28, 11, 19, 1),
      ),
      breast(
        "sample-breast-1322",
        "right",
        localIso(2026, 9, 28, 13, 22),
        localIso(2026, 9, 28, 13, 29, 9),
      ),
      {
        id: "sample-medicine-1354",
        kind: "medicine",
        at: localIso(2026, 9, 28, 13, 54),
        name: "Vitamina D",
        amount: 2,
        unit: "drops",
        note: "",
      },
      sleep(
        "sample-sleep-1448",
        localIso(2026, 9, 28, 14, 48),
        localIso(2026, 9, 28, 16, 0),
      ),
      breast(
        "sample-breast-1603",
        "left",
        localIso(2026, 9, 28, 16, 3),
        localIso(2026, 9, 28, 16, 13),
        localIso(2026, 9, 28, 16, 11, 50),
      ),
      breast(
        "sample-breast-1751",
        "right",
        localIso(2026, 9, 28, 17, 51),
        localIso(2026, 9, 28, 17, 56, 3),
      ),
      {
        id: "sample-diaper-older",
        kind: "diaper",
        at: localIso(2026, 9, 24, 11, 9),
        condition: "wet",
        note: "",
      },
      {
        id: "sample-health-older",
        kind: "health",
        at: localIso(2026, 8, 26, 10, 9),
        title: "Consulta",
        note: "",
      },
    ],
  };
}
