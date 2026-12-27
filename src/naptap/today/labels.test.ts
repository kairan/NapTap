import assert from "node:assert/strict";
import { test } from "vitest";
import { sideLetter, t } from "@/naptap/i18n.ts";
import type { NowState } from "@/naptap/domain/now-state.ts";
import { formatClock, formatDuration, formatSummaryDuration } from "@/naptap/domain/time.ts";
import type { BreastEntry, CustomEntry, LogEntry, SleepEntry } from "@/naptap/domain/types.ts";
import {
  bedtimeText,
  gaugeDescription,
  napAllowanceText,
  napTotalText,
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

test("gaugeDescription fills the elapsed time and the band in the place's sentence", () => {
  const hint = {
    kind: "hint" as const,
    elapsedMs: 90 * 60_000,
    bandMinMs: 60 * 60_000,
    bandMaxMs: 120 * 60_000,
    place: "inside" as const,
  };
  assert.equal(
    gaugeDescription(hint, "pt"),
    t("pt", "hint.gaugeInside")
      .replace("{elapsed}", formatSummaryDuration(hint.elapsedMs))
      .replace("{min}", formatSummaryDuration(hint.bandMinMs))
      .replace("{max}", formatSummaryDuration(hint.bandMaxMs)),
  );
  assert.notEqual(gaugeDescription({ ...hint, place: "after" }, "pt"), gaugeDescription(hint, "pt"));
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

test("the next sleep is a window, 'around' one time, or the end of a window gone by", () => {
  const window = { startMs: at(12).getTime(), endMs: at(12, 45).getTime(), past: false };
  assert.equal(nextSleepText(window, "pt"), "Próximo sono 12:00 – 12:45");
  assert.equal(nextSleepText(window, "en"), "Next sleep 12:00 – 12:45");
  const point = { startMs: at(15).getTime(), endMs: at(15).getTime(), past: false };
  assert.equal(nextSleepText(point, "pt"), "Próximo sono por volta das 15:00");
  assert.equal(nextSleepText(point, "en"), "Next sleep around 15:00");
  // 2026-10-25 in Europe/Lisbon: 00:30 and 01:30 UTC both read 01:30. An hour apart is a window.
  const repeated = {
    startMs: Date.parse("2026-10-25T00:30:00Z"),
    endMs: Date.parse("2026-10-25T01:30:00Z"),
    past: false,
  };
  assert.match(nextSleepText(repeated, "pt"), /^Próximo sono \d{2}:\d{2} – \d{2}:\d{2}$/);
  const gone = { startMs: at(10).getTime(), endMs: at(10, 45).getTime(), past: true };
  assert.equal(nextSleepText(gone, "pt"), "A janela de sono terminou às 10:45");
  assert.equal(nextSleepText(gone, "en"), "The sleep window ended at 10:45");
});

test("Soneca total reads the length as Dia's summary does, and the count in words", () => {
  assert.deepEqual(napTotalText({ count: 3, ms: 2 * 3_600_000 }, "pt"), { value: "2h", detail: "3 sonecas" });
  assert.deepEqual(napTotalText({ count: 1, ms: 45 * 60_000 }, "pt"), { value: "45min", detail: "1 soneca" });
  assert.deepEqual(napTotalText({ count: 0, ms: 0 }, "en"), { value: "0min", detail: "0 naps" });
});

test("Entrada sono noturno is an hour that says it is a forecast, with its window", () => {
  const forecast = (from: number, to: number, past = false) =>
    ({ kind: "forecast", startMs: at(19, 25).getTime(), window: { startMs: from, endMs: to }, past }) as const;
  const open = forecast(at(19, 5).getTime(), at(19, 50).getTime());
  assert.deepEqual(bedtimeText(open, "pt"), { value: "19:25", note: "Previsão · 19:05 – 19:50" });
  assert.deepEqual(bedtimeText(open, "en"), { value: "19:25", note: "Forecast · 19:05 – 19:50" });
  // Min equal to max in Rotina, or an age with no window: the hour says it all.
  assert.deepEqual(bedtimeText(forecast(at(19, 25).getTime(), at(19, 25).getTime()), "pt"), { value: "19:25", note: "Previsão" });
  assert.deepEqual(bedtimeText({ ...open, window: null }, "pt"), { value: "19:25", note: "Previsão" });
  assert.deepEqual(bedtimeText(forecast(at(18, 0).getTime(), at(18, 45).getTime(), true), "pt"), {
    value: "19:25",
    note: "Previsão · a janela terminou às 18:45",
  });
  // The hour has moved on with the clock, so a window of one minute gone by is named too.
  assert.equal(
    bedtimeText(forecast(at(17, 30).getTime(), at(17, 30).getTime(), true), "pt").note,
    "Previsão · a janela terminou às 17:30",
  );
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
