import assert from "node:assert/strict";
import { test } from "vitest";
import { sideLetter, t } from "@/naptap/i18n.ts";
import { dayPlan } from "@/naptap/domain/day-plan.ts";
import { routineFor } from "@/naptap/domain/routine.ts";
import type { NowState } from "@/naptap/domain/now-state.ts";
import { formatClock, formatDuration } from "@/naptap/domain/time.ts";
import type { BreastEntry, CustomEntry, LogEntry, SleepEntry } from "@/naptap/domain/types.ts";
import {
  bedtimeText,
  gaugeDescription,
  napAllowanceText,
  napTotalText,
  nextSleepLine,
  nextSleepText,
  recentValueLabel,
  stateHeading,
  stateKicker,
  timeSpan,
} from "./labels.ts";

const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0);
const iso = (date: Date) => date.toISOString();

const feeding = (side: "left" | "right" | null, paused: boolean): NowState => ({
  kind: "feeding",
  feed: paused || side === null ? { phase: "paused", since: iso(at(10)) } : { phase: "running", side, since: iso(at(10)) },
  elapsedMs: 0,
  sleepId: null,
  sinceLastFeedMs: null,
});

test("stateHeading names the state, and a running feed names its side", () => {
  assert.equal(stateHeading({ kind: "neutral", sinceLastFeedMs: null }, "pt"), t("pt", "state.neutral"));
  assert.equal(
    stateHeading({ kind: "awake", since: iso(at(9)), elapsedMs: 0, sinceLastFeedMs: null }, "pt"),
    t("pt", "state.awake"),
  );
  assert.equal(
    stateHeading({ kind: "sleeping", since: iso(at(9)), elapsedMs: 0, sinceLastFeedMs: null }, "pt"),
    t("pt", "state.sleeping"),
  );
  assert.equal(
    stateHeading(feeding("left", false), "pt"),
    `${t("pt", "state.feeding")} ${sideLetter("left", "pt")}`,
  );
  assert.equal(stateHeading(feeding("left", true), "pt"), t("pt", "state.feeding"));
  assert.equal(stateHeading(feeding(null, false), "pt"), t("pt", "state.feeding"));
});

test("stateKicker says how long awake, and is the heading otherwise", () => {
  const awake: NowState = { kind: "awake", since: iso(at(9)), elapsedMs: 0, sinceLastFeedMs: null };
  assert.equal(stateKicker(awake, "pt"), t("pt", "journal.awakeFor"));
  assert.equal(stateKicker(feeding("right", false), "en"), stateHeading(feeding("right", false), "en"));
});

test("gaugeDescription fills the elapsed time and the window, inside it or past it", () => {
  const hint = { kind: "hint" as const, elapsedMs: 90 * 60_000, windowMs: 120 * 60_000, past: false };
  assert.equal(gaugeDescription(hint, "pt"), "Acordado há 1h 30min, dentro da janela de sono de 2h.");
  assert.equal(
    gaugeDescription({ ...hint, elapsedMs: 150 * 60_000, past: true }, "en"),
    "Awake for 2h 30min, past the 2h wake window.",
  );
});

const sleep = (start: Date, end: Date | null): SleepEntry => ({
  id: "s",
  kind: "sleep",
  startedAt: iso(start),
  endedAt: end ? iso(end) : null,
  note: "",
});

test("timeSpan is the clock for an instant and the span for a timed entry", () => {
  const diaper: LogEntry = { id: "d", kind: "diaper", at: iso(at(10, 18)), condition: "wet", note: "" };
  assert.equal(timeSpan(at(10, 18), diaper, "pt"), formatClock(at(10, 18)));
  assert.equal(timeSpan(at(10, 18), undefined, "pt"), formatClock(at(10, 18)));
  assert.equal(
    timeSpan(at(10, 18), sleep(at(10, 18), at(10, 52)), "pt"),
    `${formatClock(at(10, 18))} – ${formatClock(at(10, 52))}`,
  );
  assert.equal(
    timeSpan(at(10, 18), sleep(at(10, 18), null), "pt"),
    `${formatClock(at(10, 18))} – ${t("pt", "timer.inProgress")}`,
  );
});

test("timeSpan keeps a carried-over entry's own start", () => {
  const night = sleep(new Date(2026, 8, 27, 21, 5), at(6, 30));
  assert.equal(
    timeSpan(new Date(2026, 8, 28, 0, 0), night, "pt"),
    `${formatClock(new Date(2026, 8, 27, 21, 5))} – ${formatClock(at(6, 30))}`,
  );
});

test("recentValueLabel counts a running timer and sums a finished feed", () => {
  const now = at(12);
  assert.equal(
    recentValueLabel(sleep(at(11), null), "x", now, "pt"),
    formatDuration(60 * 60_000, "pt"),
  );
  const timer: CustomEntry = {
    id: "c",
    kind: "custom",
    mode: "timer",
    typeId: "t",
    startedAt: iso(at(11, 30)),
    endedAt: null,
    note: "",
  };
  assert.equal(recentValueLabel(timer, "x", now, "pt"), formatDuration(30 * 60_000, "pt"));
  const feed: BreastEntry = {
    id: "b",
    kind: "breast",
    startedAt: iso(at(10)),
    endedAt: iso(at(10, 20)),
    runs: [
      { side: "left", startedAt: iso(at(10)), endedAt: iso(at(10, 10)) },
      { side: "right", startedAt: iso(at(10, 10)), endedAt: iso(at(10, 20)) },
    ],
    note: "",
  };
  assert.equal(recentValueLabel(feed, "x", now, "pt"), "20min");
  // At the breast for 92 seconds of a seven-minute feed: the seconds stay, the pause does not.
  const paused: BreastEntry = {
    ...feed,
    endedAt: iso(at(10, 7)),
    runs: [{ side: "right", startedAt: iso(at(10)), endedAt: iso(new Date(at(10).getTime() + 92_000)) }],
  };
  assert.equal(recentValueLabel(paused, "x", now, "pt"), "1min 32 s");
});

test("recentValueLabel shows the active side of a running feed, and nothing when paused", () => {
  const now = at(12);
  const running: BreastEntry = {
    id: "b",
    kind: "breast",
    startedAt: iso(at(11, 50)),
    endedAt: null,
    runs: [{ side: "left", startedAt: iso(at(11, 50)), endedAt: null }],
    note: "",
  };
  assert.equal(recentValueLabel(running, "x", now, "pt"), formatDuration(10 * 60_000, "pt"));
  const paused: BreastEntry = {
    ...running,
    runs: [{ side: "left", startedAt: iso(at(11, 50)), endedAt: iso(at(11, 55)) }],
  };
  assert.equal(recentValueLabel(paused, "x", now, "pt"), "");
});

test("recentValueLabel falls back to the row's own value", () => {
  const diaper: LogEntry = { id: "d", kind: "diaper", at: iso(at(10)), condition: "wet", note: "" };
  assert.equal(recentValueLabel(diaper, "molhada", at(12), "pt"), "molhada");
  assert.equal(recentValueLabel(undefined, "molhada", at(12), "pt"), "molhada");
  assert.equal(recentValueLabel(sleep(at(9), at(10)), "1h", at(12), "pt"), "1h");
});

test("the next sleep is around an hour, or when its window ended once it has gone by", () => {
  const due = { atMs: at(12, 45).getTime(), past: false };
  assert.equal(nextSleepText(due, "pt"), "Próximo sono por volta das 12:45");
  assert.equal(nextSleepText(due, "en"), "Next sleep around 12:45");
  const gone = { atMs: at(10, 45).getTime(), past: true };
  assert.equal(nextSleepText(gone, "pt"), "A janela de sono terminou às 10:45");
  assert.equal(nextSleepText(gone, "en"), "The sleep window ended at 10:45");
});

test("the next-sleep line goes where Plano de hoje names that hour, and stays where it does not", () => {
  const due = { atMs: at(12, 45).getTime(), past: false };
  const gone = { ...due, past: true };
  const night = (ends: Date | null): SleepEntry => ({
    id: "n",
    kind: "sleep",
    startedAt: iso(new Date(2026, 8, 27, 20)),
    endedAt: ends && iso(ends),
    sleepKind: "night",
    note: "",
  });
  const planOf = (birthDate: string, entries: LogEntry[], now = at(11)) => {
    const routine = routineFor(birthDate, [], now);
    assert.ok(routine);
    return dayPlan(entries, routine, now);
  };
  const napping = planOf("2026-01-20", [night(at(7))]);
  assert.ok(napping.kind === "plan");
  assert.ok(nextSleepLine(due, napping) === null);
  assert.equal(nextSleepLine(gone, napping), gone);
  // 14 months: the plan goes straight to the night, and says nothing of a sleep before it.
  const noNaps = planOf("2025-07-20", [night(at(7))]);
  assert.ok(noNaps.kind === "plan" && noNaps.naps.length === 0);
  assert.equal(nextSleepLine(due, noNaps), due);
  const nap: SleepEntry = { id: "a", kind: "sleep", startedAt: iso(at(9)), endedAt: iso(at(10)), sleepKind: "nap", note: "" };
  const napAllTheSame = planOf("2025-07-20", [night(at(7)), nap]);
  assert.ok(napAllTheSame.kind === "plan" && napAllTheSame.naps.length === 1);
  assert.equal(nextSleepLine(due, napAllTheSame), due);
  // Up again in a night begun this evening, for less than a wake window or for more.
  const waking = { ...night(at(19, 30)), id: "t", startedAt: iso(at(19)) };
  const inTheNight = planOf("2026-01-20", [night(at(7)), waking], at(23, 30));
  assert.ok(inTheNight.kind === "plan" && inTheNight.night.started);
  assert.ok(nextSleepLine(due, inTheNight) === null);
  assert.ok(nextSleepLine(gone, inTheNight) === null);
  assert.equal(nextSleepLine(due, planOf("2026-01-20", [])), due);
  assert.equal(nextSleepLine(due, null), due);
  assert.ok(nextSleepLine(null, napping) === null);
});

test("Soneca total reads the length as Dia's summary does, and the count in words", () => {
  assert.deepEqual(napTotalText({ count: 3, ms: 2 * 3_600_000 }, "pt"), { value: "2h", detail: "3 sonecas" });
  assert.deepEqual(napTotalText({ count: 1, ms: 45 * 60_000 }, "pt"), { value: "45min", detail: "1 soneca" });
  assert.deepEqual(napTotalText({ count: 0, ms: 0 }, "en"), { value: "0min", detail: "0 naps" });
});

test("Entrada sono noturno says the night has begun, or what the plan is missing", () => {
  assert.deepEqual(bedtimeText({ kind: "started" }, "pt"), { value: "Já começou", note: null });
  assert.deepEqual(bedtimeText({ kind: "no-wake" }, "pt"), { value: "—", note: "Registe o sono da noite" });
  assert.deepEqual(bedtimeText({ kind: "needs-birth-date" }, "pt"), { value: "—", note: null });
});

test("the line under Soneca total says what is left, and the minimum when the naps are under it", () => {
  const MIN = 60_000;
  const range = { minMs: 150 * MIN, maxMs: 210 * MIN };
  assert.equal(
    napAllowanceText({ ...range, place: "under", leftMs: 68 * MIN }, "pt"),
    "Mín. 2h 30min · sobra 1h 8min",
  );
  assert.equal(napAllowanceText({ ...range, place: "inside", leftMs: 30 * MIN }, "pt"), "Sobra 30min");
  assert.equal(napAllowanceText({ ...range, place: "over", leftMs: 0 }, "pt"), "Acima do máximo de 3h 30min");
});
