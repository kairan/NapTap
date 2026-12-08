import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { MINUTE_MS, type Reminder } from "@/naptap/domain/reminders.ts";
import { failedWith, idle, loading, ok } from "@/naptap/domain/remote.ts";
import type { EventType, LogEntry } from "@/naptap/domain/types.ts";
import {
  accountReminderSummary,
  dueReminderItems,
  orbReminderStates,
  reminderCardView,
  reminderRowItems,
  reminderSummary,
} from "./reminder-view.ts";

const bath: EventType = { id: "t-bath", name: "Banho", icon: "bath", color: "turquoise", timed: true };
const bottle: EventType = { id: "t-bottle", name: "Biberão", icon: "bottle", color: "sky", timed: false };

describe("reminderSummary", () => {
  test("formats nothing, after-only, times-only and both", () => {
    assert.equal(reminderSummary(undefined, "pt"), "Sem lembretes");
    assert.equal(reminderSummary(undefined, "en"), "No reminders");
    assert.equal(
      reminderSummary({ target: { kind: "breast" }, afterMs: 150 * MINUTE_MS, times: [] }, "pt"),
      "Depois de 2h 30min",
    );
    assert.equal(
      reminderSummary({ target: { kind: "medicine" }, times: ["08:00", "20:00"] }, "pt"),
      "08:00, 20:00",
    );
    assert.equal(
      reminderSummary({ target: { kind: "medicine" }, afterMs: 180 * MINUTE_MS, times: ["08:00", "20:00"] }, "pt"),
      "Depois de 3h · 08:00, 20:00",
    );
    assert.equal(
      reminderSummary({ target: { kind: "medicine" }, afterMs: 180 * MINUTE_MS, times: ["08:00"] }, "en"),
      "After 3h · 08:00",
    );
  });
});

describe("reminderRowItems", () => {
  test("lists the five built-in activities first, then custom event types", () => {
    const reminders: Reminder[] = [
      { target: { kind: "medicine" }, times: ["08:00", "20:00"] },
      { target: { kind: "custom", typeId: "t-bath" }, afterMs: 24 * 60 * MINUTE_MS, times: [] },
    ];
    const items = reminderRowItems(reminders, [bath, bottle], "pt");
    assert.deepEqual(
      items.map((item) => item.key),
      ["sleep", "breast", "medicine", "diaper", "health", "type:t-bath", "type:t-bottle"],
    );
    assert.equal(items[2]?.summary, "08:00, 20:00");
    assert.equal(items[2]?.hasReminder, true);
    assert.equal(items[0]?.summary, "Sem lembretes");
    assert.equal(items[0]?.hasReminder, false);
    assert.equal(items[5]?.name, "Banho");
    assert.equal(items[5]?.summary, "Depois de 24h");
    assert.equal(items[6]?.summary, "Sem lembretes");
  });
});

describe("orbReminderStates", () => {
  test("returns armed/due states only when notifications are on for this phone", () => {
    const now = new Date(2026, 8, 28, 15, 0);
    const entries: LogEntry[] = [
      {
        id: "s1",
        kind: "sleep",
        startedAt: new Date(2026, 8, 28, 13, 30).toISOString(),
        endedAt: new Date(2026, 8, 28, 14, 0).toISOString(),
        note: "",
      },
    ];
    const reminders: Reminder[] = [
      { target: { kind: "sleep" }, afterMs: 30 * MINUTE_MS, times: [] },
      { target: { kind: "custom", typeId: "t-bath" }, times: ["19:00"] },
    ];
    assert.deepEqual([...orbReminderStates(reminders, entries, now, false)], []);
    assert.deepEqual(
      [...orbReminderStates(reminders, entries, now, true)],
      [
        ["sleep", "due"],
        ["type:t-bath", "armed"],
      ],
    );
  });
});

describe("dueReminderItems", () => {
  test("lists passed reminders oldest-first, skips dismissed ones, and is empty when notifications are off", () => {
    const now = new Date(2026, 8, 28, 15, 0);
    const entries: LogEntry[] = [
      {
        id: "s1",
        kind: "sleep",
        startedAt: new Date(2026, 8, 28, 13, 30).toISOString(),
        endedAt: new Date(2026, 8, 28, 14, 0).toISOString(),
        note: "",
      },
    ];
    const reminders: Reminder[] = [
      { target: { kind: "sleep" }, afterMs: 30 * MINUTE_MS, times: [] },
      { target: { kind: "medicine" }, times: ["14:00", "20:00"] },
      { target: { kind: "custom", typeId: "t-bath" }, times: ["19:00"] },
    ];
    assert.deepEqual(dueReminderItems(reminders, entries, [bath], now, "pt", false), []);
    const items = dueReminderItems(reminders, entries, [bath], now, "pt", true);
    assert.deepEqual(
      items.map((item) => [item.key, item.ago]),
      [
        ["medicine", "há 1h"],
        ["sleep", "há 30min"],
      ],
    );
    const dismissed = new Map([["medicine", items[0]!.dueAtMs]]);
    const afterDismiss = dueReminderItems(reminders, entries, [bath], now, "pt", true, dismissed);
    assert.deepEqual(afterDismiss.map((item) => item.key), ["sleep"]);
  });
});

describe("accountReminderSummary", () => {
  test("covers every status and singular/plural counts", () => {
    assert.equal(accountReminderSummary("checking", 0, "pt"), "A verificar…");
    assert.equal(accountReminderSummary("on", 0, "pt"), "Ligados");
    assert.equal(accountReminderSummary("on", 1, "pt"), "Ligados · 1 tipo");
    assert.equal(accountReminderSummary("on", 3, "pt"), "Ligados · 3 tipos");
    assert.equal(accountReminderSummary("on", 1, "en"), "On · 1 type");
    assert.equal(accountReminderSummary("on", 2, "en"), "On · 2 types");
    assert.equal(accountReminderSummary("off", 2, "pt"), "Desligados");
    assert.equal(accountReminderSummary("denied", 0, "pt"), "Bloqueados");
    assert.equal(accountReminderSummary("needs-install", 0, "pt"), "Adicionar ao ecrã principal");
    assert.equal(accountReminderSummary("unavailable", 0, "pt"), "Indisponíveis");
    assert.equal(accountReminderSummary("unsupported", 0, "pt"), "Não suportados");
  });
});

describe("reminderCardView", () => {
  test("maps checking, off (with and without rules), on (with and without rules), and blocked/install/unsupported/unavailable", () => {
    const checking = reminderCardView({ status: "checking", busy: false, failed: false, sync: idle }, 0, "pt");
    assert.equal(checking.action?.disabled, true);
    assert.equal(checking.action?.primary, false);
    assert.ok(checking.problem === null);

    const offFirst = reminderCardView({ status: "off", busy: false, failed: false, sync: idle }, 0, "pt");
    assert.equal(offFirst.action?.kind, "on");
    assert.equal(offFirst.action?.primary, true);
    assert.match(offFirst.description, /alguns minutos/);

    const offWithRules = reminderCardView({ status: "off", busy: true, failed: false, sync: idle }, 2, "pt");
    assert.equal(offWithRules.action?.disabled, true);
    assert.match(offWithRules.description, /Nada chega/);

    const onEmpty = reminderCardView({ status: "on", busy: false, failed: false, sync: ok(null) }, 0, "pt");
    assert.equal(onEmpty.action?.kind, "off");
    assert.equal(onEmpty.action?.primary, false);
    assert.match(onEmpty.description, /Escolha um tipo/);

    const onWithRules = reminderCardView({ status: "on", busy: false, failed: false, sync: loading }, 2, "pt");
    assert.ok(onWithRules.problem === null);

    for (const status of ["denied", "needs-install", "unsupported", "unavailable"] as const) {
      const view = reminderCardView({ status, busy: false, failed: false, sync: idle }, 0, "pt");
      assert.ok(view.action === null, status);
    }
  });

  test("surfaces toggle failure and each server sync problem, with retry only where retrying helps", () => {
    const turnOnFail = reminderCardView({ status: "off", busy: false, failed: true, sync: idle }, 0, "pt");
    assert.match(turnOnFail.problem?.text ?? "", /ligar/);
    assert.equal(turnOnFail.problem?.retry, undefined);

    const turnOffFail = reminderCardView({ status: "on", busy: false, failed: true, sync: idle }, 1, "pt");
    assert.match(turnOffFail.problem?.text ?? "", /desligar/);

    const retry = () => {};
    const failed = reminderCardView(
      { status: "on", busy: false, failed: false, sync: failedWith("failed", retry) },
      1,
      "pt",
    );
    assert.equal(failed.problem?.retry, retry);
    assert.match(failed.problem?.text ?? "", /enviar/);

    const unavailable = reminderCardView(
      { status: "on", busy: false, failed: false, sync: failedWith("unavailable", retry) },
      1,
      "pt",
    );
    assert.equal(unavailable.problem?.retry, retry);

    const full = reminderCardView(
      { status: "on", busy: false, failed: false, sync: failedWith("full", retry) },
      1,
      "pt",
    );
    assert.equal(full.problem?.retry, undefined);
    assert.match(full.problem?.text ?? "", /mais telemóveis/);

    const busy = reminderCardView(
      { status: "on", busy: false, failed: false, sync: failedWith("busy", retry) },
      1,
      "pt",
    );
    assert.equal(busy.problem?.retry, undefined);
    assert.match(busy.problem?.text ?? "", /amanhã/);
  });
});
