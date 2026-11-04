import assert from "node:assert/strict";
import { test } from "vitest";
import { t } from "@/daybook/i18n.ts";
import { formatDuration, formatLiveDuration } from "@/daybook/domain/time.ts";
import { durationLabel, runningSubtitle, sideDurationLabel, sideLabel } from "./timer-labels.ts";

test("sideLabel names the move of each button while a side runs", () => {
  assert.equal(sideLabel("pt", "left", "left", false), `(E) ${t("pt", "timer.stop")}`);
  assert.equal(sideLabel("pt", "right", "left", false), `(D) ${t("pt", "timer.resume")}`);
  assert.equal(sideLabel("en", "right", "right", false), `(R) ${t("en", "timer.stop")}`);
});

test("sideLabel is the plain side name when nothing runs, and Resume on a finished feed", () => {
  assert.equal(sideLabel("pt", "left", null, false), t("pt", "breast.sideLeft"));
  assert.equal(sideLabel("en", "right", null, false), t("en", "breast.sideRight"));
  assert.equal(sideLabel("pt", "right", null, true), `(D) ${t("pt", "timer.resume")}`);
  assert.equal(sideLabel("en", "left", "left", true), `(L) ${t("en", "timer.resume")}`);
});

test("runningSubtitle says in progress, or how long ago it ended", () => {
  const now = Date.parse("2026-09-28T15:00:00.000Z");
  assert.equal(runningSubtitle("pt", null, now), t("pt", "timer.inProgressEllipsis"));
  assert.ok(
    runningSubtitle("en", "2026-09-28T14:00:00.000Z", now).startsWith(`${t("en", "card.ended")}: `),
  );
});

test("a running timer shows whole minutes and a finished one shows it exact", () => {
  assert.equal(durationLabel(75_000, true, "pt"), formatLiveDuration(75_000));
  assert.equal(durationLabel(75_000, false, "pt"), formatDuration(75_000, "pt"));
  assert.equal(sideDurationLabel(75_000, true, "en"), formatLiveDuration(75_000));
  assert.equal(sideDurationLabel(75_000, false, "en"), formatDuration(75_000, "en"));
});
