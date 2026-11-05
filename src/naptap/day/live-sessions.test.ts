import assert from "node:assert/strict";
import { test } from "vitest";
import { nowState } from "@/naptap/domain/now-state.ts";
import { startSide } from "@/naptap/domain/log/breast.ts";
import { startSleep } from "@/naptap/domain/log/sleep.ts";
import { t } from "@/naptap/i18n.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import { liveSessions } from "./live-sessions.ts";

const now = new Date(2026, 8, 28, 15, 0, 0);

test("nothing runs, nothing is listed", () => {
  const state = emptyState();
  assert.deepEqual(liveSessions(nowState(state.entries, now), state.entries, now, true, "pt"), []);
});

test("a running sleep is a card that wakes it", () => {
  const state = startSleep(emptyState(), new Date(2026, 8, 28, 14, 0, 0));
  const [card, ...rest] = liveSessions(nowState(state.entries, now), state.entries, now, true, "pt");
  assert.equal(rest.length, 0);
  assert.equal(card?.kind, "sleeping");
  assert.deepEqual(card?.action, { type: "stop-sleep" });
  assert.equal(card?.label, t("pt", "action.woke"));
});

test("a sleep under a feed lists the feed first, then the sleep", () => {
  let state = startSleep(emptyState(), new Date(2026, 8, 28, 14, 0, 0));
  state = startSide(state, "left", new Date(2026, 8, 28, 14, 30, 0));
  const cards = liveSessions(nowState(state.entries, now), state.entries, now, true, "pt");
  assert.deepEqual(cards.map((card) => card.kind), ["feeding", "sleeping"]);
  assert.deepEqual(cards[0]?.action, { type: "end-feed" });
  assert.deepEqual(cards[1]?.action, { type: "stop-sleep" });
});

test("another day lists no live card", () => {
  const state = startSleep(emptyState(), new Date(2026, 8, 28, 14, 0, 0));
  assert.deepEqual(liveSessions(nowState(state.entries, now), state.entries, now, false, "pt"), []);
});
