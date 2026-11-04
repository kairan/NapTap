import assert from "node:assert/strict";
import { test } from "vitest";
import { sideLetter, t } from "@/daybook/i18n.ts";
import type { NowState } from "@/daybook/domain/now-state.ts";
import { formatClock, formatDuration, formatSummaryDuration } from "@/daybook/domain/time.ts";
import type { BreastEntry, CustomEntry, DaybookEntry, SleepEntry } from "@/daybook/domain/types.ts";
import { gaugeDescription, recentValueLabel, stateHeading, stateKicker, timeSpan } from "./labels.ts";

const at = (hour: number, minute = 0) => new Date(2026, 8, 28, hour, minute, 0);
const iso = (date: Date) => date.toISOString();

const feeding = (side: "left" | "right" | null, paused: boolean): NowState => ({
  kind: "feeding",
  since: iso(at(10)),
  elapsedMs: 0,
  side,
  paused,
  sleepingSince: null,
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
  const diaper: DaybookEntry = { id: "d", kind: "diaper", at: iso(at(10, 18)), condition: "wet", note: "" };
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
  assert.equal(recentValueLabel(feed, "x", now, "pt"), formatSummaryDuration(20 * 60_000));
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
  const diaper: DaybookEntry = { id: "d", kind: "diaper", at: iso(at(10)), condition: "wet", note: "" };
  assert.equal(recentValueLabel(diaper, "molhada", at(12), "pt"), "molhada");
  assert.equal(recentValueLabel(undefined, "molhada", at(12), "pt"), "molhada");
  assert.equal(recentValueLabel(sleep(at(9), at(10)), "1h", at(12), "pt"), "1h");
});
