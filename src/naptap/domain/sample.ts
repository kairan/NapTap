import type { BreastEntry, LogEntry, LogState, Side, SleepEntry, SleepKind } from "./types.ts";
import { isTimed } from "./entry-span.ts";
import { startOfDay } from "./time.ts";

export const SAMPLE_SEED = "isaac-2026-09-28";

const SAMPLE_ANCHOR = new Date(2026, 8, 28);

type SampleOptions = {
  /** Extra daytime entries on the day before the anchor (for prev-day testing). */
  fillYesterday?: boolean;
};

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

function isoAt(anchor: Date, dayOffset: number, hour: number, minute: number, second = 0): string {
  const day = new Date(anchor);
  day.setDate(day.getDate() + dayOffset);
  return localIso(
    day.getFullYear(),
    day.getMonth() + 1,
    day.getDate(),
    hour,
    minute,
    second,
  );
}

// Every sample sleep carries the parent's mark, as one logged from the edit page would: Hoje's
// Soneca total and Entrada sono noturno count only marked naps and nights.
function sleep(id: string, start: string, end: string, sleepKind: SleepKind): SleepEntry {
  return { id, kind: "sleep", startedAt: start, endedAt: end, sleepKind, note: "" };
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

function todayEntries(anchor: Date): LogEntry[] {
  return [
    sleep(
      "sample-sleep-night",
      isoAt(anchor, -1, 19, 48, 40),
      isoAt(anchor, 0, 2, 44, 10),
      "night",
    ),
    breast("sample-breast-0246", "left", isoAt(anchor, 0, 2, 46), isoAt(anchor, 0, 2, 56)),
    sleep("sample-sleep-0304", isoAt(anchor, 0, 3, 4), isoAt(anchor, 0, 5, 8), "night"),
    breast(
      "sample-breast-0510",
      "right",
      isoAt(anchor, 0, 5, 10, 9),
      isoAt(anchor, 0, 5, 20),
    ),
    sleep("sample-sleep-0523", isoAt(anchor, 0, 5, 23, 40), isoAt(anchor, 0, 6, 58, 10), "night"),
    breast(
      "sample-breast-0716",
      "left",
      isoAt(anchor, 0, 7, 16),
      isoAt(anchor, 0, 7, 24, 33),
    ),
    sleep("sample-sleep-0847", isoAt(anchor, 0, 8, 47, 31), isoAt(anchor, 0, 9, 14), "nap"),
    breast(
      "sample-breast-0926",
      "right",
      isoAt(anchor, 0, 9, 26, 3),
      isoAt(anchor, 0, 9, 34),
    ),
    breast(
      "sample-breast-1112",
      "left",
      isoAt(anchor, 0, 11, 12),
      isoAt(anchor, 0, 11, 19, 1),
    ),
    breast(
      "sample-breast-1322",
      "right",
      isoAt(anchor, 0, 13, 22),
      isoAt(anchor, 0, 13, 29, 9),
    ),
    {
      id: "sample-medicine-1354",
      kind: "medicine",
      at: isoAt(anchor, 0, 13, 54),
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      note: "",
    },
    sleep("sample-sleep-1448", isoAt(anchor, 0, 14, 48), isoAt(anchor, 0, 16, 0), "nap"),
    breast(
      "sample-breast-1603",
      "left",
      isoAt(anchor, 0, 16, 3),
      isoAt(anchor, 0, 16, 13),
      isoAt(anchor, 0, 16, 11, 50),
    ),
    breast(
      "sample-breast-1751",
      "right",
      isoAt(anchor, 0, 17, 51),
      isoAt(anchor, 0, 17, 56, 3),
    ),
  ];
}

function yesterdayDaytimeEntries(anchor: Date): LogEntry[] {
  return [
    sleep("sample-y-sleep-am", isoAt(anchor, -1, 9, 10), isoAt(anchor, -1, 10, 35), "nap"),
    breast(
      "sample-y-breast-am",
      "right",
      isoAt(anchor, -1, 10, 40),
      isoAt(anchor, -1, 10, 48),
    ),
    {
      id: "sample-y-diaper-am",
      kind: "diaper",
      at: isoAt(anchor, -1, 11, 5),
      condition: "wet",
      note: "",
    },
    sleep("sample-y-sleep-nap", isoAt(anchor, -1, 12, 20), isoAt(anchor, -1, 13, 45), "nap"),
    breast(
      "sample-y-breast-pm",
      "left",
      isoAt(anchor, -1, 13, 50),
      isoAt(anchor, -1, 14, 2),
    ),
    breast(
      "sample-y-breast-evening",
      "right",
      isoAt(anchor, -1, 17, 5),
      isoAt(anchor, -1, 17, 12),
    ),
    {
      id: "sample-y-diaper-pm",
      kind: "diaper",
      at: isoAt(anchor, -1, 17, 20),
      condition: "both",
      note: "",
    },
  ];
}

function olderEntries(anchor: Date): LogEntry[] {
  return [
    {
      id: "sample-diaper-older",
      kind: "diaper",
      at: isoAt(anchor, -4, 11, 9),
      condition: "wet",
      note: "",
    },
    {
      id: "sample-health-older",
      kind: "health",
      at: isoAt(anchor, -33, 10, 9),
      title: "Consulta",
      note: "",
    },
  ];
}

function buildSampleState(anchor: Date, options: SampleOptions = {}): LogState {
  const entries: LogEntry[] = [
    ...(options.fillYesterday ? yesterdayDaytimeEntries(anchor) : []),
    ...todayEntries(anchor),
    ...olderEntries(anchor),
  ];
  return {
    locale: "pt",
    skyTheme: "auto",
    baby: { name: "Isaac", birthDate: "2026-04-22" },
    routine: [],
    eventTypes: [],
    entries,
  };
}

/** Fixed Isaac day used by unit tests (Monday 28 September 2026). */
export function sampleState(): LogState {
  return buildSampleState(SAMPLE_ANCHOR);
}

/**
 * Isaac day anchored to the caller's local calendar today, with yesterday filled for paging tests.
 * The day is written for a whole day, so it is cut at `now`: what has not started is left out (an
 * entry ahead of the clock would read "daqui a …" and contradict the rest of the screen), and what
 * has started but not ended is still running, as it would be on a real phone.
 */
export function sampleStateForNow(now: Date): LogState {
  const state = buildSampleState(startOfDay(now), { fillYesterday: true });
  const nowMs = now.getTime();
  return {
    ...state,
    entries: state.entries.flatMap((entry) => {
      const cut = cutAt(entry, nowMs);
      return cut ? [cut] : [];
    }),
  };
}

function cutAt(entry: LogEntry, nowMs: number): LogEntry | null {
  if (!isTimed(entry)) return Date.parse(entry.at) <= nowMs ? entry : null;
  if (Date.parse(entry.startedAt) > nowMs) return null;
  if (entry.endedAt !== null && Date.parse(entry.endedAt) <= nowMs) return entry;
  if (entry.kind !== "breast") return { ...entry, endedAt: null };
  // A feed runs on the side it is on now; a side that has not started yet is left out.
  const runs = entry.runs.filter((run) => Date.parse(run.startedAt) <= nowMs);
  const last = runs.length - 1;
  return {
    ...entry,
    endedAt: null,
    runs: runs.map((run, index) => (index === last && (run.endedAt === null || Date.parse(run.endedAt) > nowMs) ? { ...run, endedAt: null } : run)),
  };
}
