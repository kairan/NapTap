import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
  CustomEvent: dom.window.CustomEvent,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import assert from "node:assert/strict";
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, test, vi } from "vitest";
import { MINUTE_MS } from "@/naptap/domain/reminders.ts";
import { idle, ok } from "@/naptap/domain/remote.ts";
import type { EventType, LogState } from "@/naptap/domain/types.ts";
import { AppShell } from "@/naptap/shell.tsx";
import { commitState } from "@/naptap/storage/commit.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import { RemindersTestProvider } from "@/reminders/reminders-context.tsx";
import type { Reminders } from "@/reminders/use-reminders.ts";

const nowMs = new Date(2026, 8, 28, 15, 0, 0).getTime();
const bath: EventType = { id: "t-bath", name: "Banho", icon: "bath", color: "turquoise", timed: true };

function makeReminders(patch: Partial<Reminders> = {}): Reminders {
  return {
    status: "on",
    sync: ok(null),
    busy: false,
    failed: false,
    turnOn: vi.fn(async () => {}),
    turnOff: vi.fn(async () => {}),
    ...patch,
  };
}

function ShellHarness({
  initial,
  reminders,
  onStore,
}: {
  initial: LogState;
  reminders: Reminders;
  onStore: (read: () => LogState, write: (next: LogState) => void) => void;
}) {
  const ref = useRef(initial);
  const [store, setStore] = useState(initial);
  useEffect(() => {
    onStore(
      () => ref.current,
      (next) => {
        ref.current = next;
        setStore(next);
      },
    );
  }, [onStore]);

  const api: LogApi = {
    now: nowMs,
    readNow: () => nowMs,
    ready: true,
    recovered: false,
    saveError: false,
    store,
    commit(recipe) {
      return commitState(
        ref.current,
        recipe,
        (next) => {
          ref.current = next;
          setStore(next);
          return true;
        },
        new Date(nowMs),
      ).outcome;
    },
  };

  return (
    <LogTestProvider value={api}>
      <RemindersTestProvider value={reminders}>
        <AppShell />
      </RemindersTestProvider>
    </LogTestProvider>
  );
}

async function renderShell(options: {
  state?: Partial<LogState>;
  reminders?: Partial<Reminders>;
} = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const reminders = makeReminders(options.reminders);
  let getStore: () => LogState = () => emptyState();
  let setOtherTab: (next: LogState) => void = () => {};

  await act(async () => {
    root.render(
      <ShellHarness
        initial={{ ...emptyState(), eventTypes: [bath], ...options.state }}
        reminders={reminders}
        onStore={(read, write) => {
          getStore = read;
          setOtherTab = write;
        }}
      />,
    );
  });

  return {
    container,
    otherTab: (fn: (state: LogState) => LogState) =>
      act(async () => {
        setOtherTab(fn(getStore()));
      }),
    unmount: () =>
      act(async () => {
        root.unmount();
      }),
  };
}

function click(el: Element | null) {
  assert.ok(el, "expected element to click");
  return act(async () => {
    (el as HTMLElement).click();
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  window.localStorage.clear();
  document.body.innerHTML = "";
});

describe("Hoje reminders integration", () => {
  test("hides the header bell when NEXT_PUBLIC_REMINDERS is off, and opens Lembretes from Hoje when on", async () => {
    vi.stubEnv("NEXT_PUBLIC_REMINDERS", "");
    const offView = await renderShell();
    assert.ok(offView.container.querySelector('[data-testid="naptap-reminders-open"]') === null);
    await offView.unmount();

    vi.stubEnv("NEXT_PUBLIC_REMINDERS", "1");
    const onView = await renderShell({ reminders: { status: "on" } });
    const bellBtn = onView.container.querySelector('[data-testid="naptap-reminders-open"]');
    assert.ok(bellBtn, "header bell button renders beside the baby avatar");
    await click(bellBtn);
    assert.ok(onView.container.querySelector('[data-testid="naptap-reminders-status"]'), "Lembretes page opened");
    await onView.unmount();
  });

  test("shows due card and orb bells with aria-describedby; dismissing hides the card while keeping the orb red until a new entry", async () => {
    vi.stubEnv("NEXT_PUBLIC_REMINDERS", "1");
    const remindersList = [
      { target: { kind: "sleep" as const }, afterMs: 30 * MINUTE_MS, times: [] },
      {
        target: { kind: "custom" as const, typeId: "t-bath" },
        times: ["19:00"],
        since: { "19:00": new Date(2026, 8, 28, 12, 0).toISOString() },
      },
    ];
    const entries = [
      {
        id: "s1",
        kind: "sleep" as const,
        startedAt: new Date(2026, 8, 28, 13, 30).toISOString(),
        endedAt: new Date(2026, 8, 28, 14, 0).toISOString(),
        note: "",
      },
    ];

    const onView = await renderShell({
      state: { entries, reminders: remindersList },
      reminders: { status: "on" },
    });
    const dueCard = onView.container.querySelector('[data-testid="naptap-due-reminders"]');
    assert.ok(dueCard, "due reminders card renders above history list");
    assert.match(dueCard.textContent ?? "", /Sono/);
    assert.match(dueCard.textContent ?? "", /há 30min/);

    const sleepOrb = onView.container.querySelector('[data-testid="sky-orb-sleep"]');
    const breastOrb = onView.container.querySelector('[data-testid="sky-orb-breast"]');
    assert.equal(sleepOrb?.getAttribute("data-reminded"), "due");
    assert.equal(sleepOrb?.querySelector(".naptap-tile-bell")?.getAttribute("data-state"), "due");
    assert.equal(breastOrb?.hasAttribute("data-reminded"), false);

    // Accessible descriptions use aria-describedby pointing to visually hidden spans.
    const description = (sleepOrb?.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => onView.container.querySelector(`#${CSS.escape(id)}`)?.textContent);
    assert.deepEqual(description, ["Lembrete pendente", "há 1h"]);
    assert.ok(breastOrb?.getAttribute("aria-describedby") === null);

    const bells = [...onView.container.querySelectorAll(".naptap-tile-bell")];
    assert.equal(bells.length, 2, "sleep + custom bath");
    assert.equal(bells[1]?.getAttribute("data-state"), "armed", "bath at 19:00 is armed");

    // Dismissing from the Lembretes card hides the card, while the orb bell stays red until a newer entry.
    await click(dueCard.querySelector('[data-action="dismiss-reminder"]'));
    assert.ok(onView.container.querySelector('[data-testid="naptap-due-reminders"]') === null);
    assert.equal(sleepOrb?.getAttribute("data-reminded"), "due");

    // Starting a new sleep clears the red state back to armed.
    await onView.otherTab((state) => ({
      ...state,
      entries: [
        ...state.entries,
        { id: "s2", kind: "sleep", startedAt: new Date(2026, 8, 28, 15, 0).toISOString(), endedAt: null, note: "" },
      ],
    }));
    assert.equal(sleepOrb?.getAttribute("data-reminded"), "armed");
    await onView.unmount();

    const offView = await renderShell({
      state: { entries, reminders: remindersList },
      reminders: { status: "off", sync: idle },
    });
    assert.equal(offView.container.querySelectorAll(".naptap-tile-bell").length, 0);
    assert.ok(offView.container.querySelector('[data-testid="naptap-due-reminders"]') === null);
    await offView.unmount();
  });

  test("tapping a due card row opens its form directly and Back returns straight to Hoje", async () => {
    vi.useFakeTimers();
    vi.stubEnv("NEXT_PUBLIC_REMINDERS", "1");
    const view = await renderShell({
      state: {
        reminders: [
          {
            target: { kind: "medicine" },
            times: ["14:00"],
            since: { "14:00": new Date(2026, 8, 28, 10, 0).toISOString() },
          },
        ],
      },
      reminders: { status: "on" },
    });

    await click(view.container.querySelector('[data-due-target="medicine"]'));
    assert.match(view.container.querySelector("h1")?.textContent ?? "", /Remédio/);
    await click(view.container.querySelector('[data-action="back"]'));
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    // Returned straight to Hoje without stopping at the Lembretes list.
    assert.ok(view.container.querySelector('[data-testid="naptap-due-reminders"]'));
    assert.ok(view.container.querySelector('[data-testid="naptap-reminders-status"]') === null);
    await view.unmount();
  });

  test("ignores a bounced double tap on dismiss within 600ms, moves focus cleanly, and allows a deliberate second tap", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(nowMs);
    vi.stubEnv("NEXT_PUBLIC_REMINDERS", "1");
    const view = await renderShell({
      state: {
        reminders: [
          {
            target: { kind: "medicine" },
            times: ["14:00"],
            since: { "14:00": new Date(2026, 8, 28, 10, 0).toISOString() },
          },
          {
            target: { kind: "diaper" },
            times: ["14:30"],
            since: { "14:30": new Date(2026, 8, 28, 10, 0).toISOString() },
          },
        ],
      },
      reminders: { status: "on" },
    });

    const firstDismiss = view.container.querySelector<HTMLButtonElement>('[data-dismiss-target="medicine"]');
    assert.ok(firstDismiss);
    firstDismiss.focus();
    await click(firstDismiss);

    const remainingDismiss = view.container.querySelector<HTMLButtonElement>('[data-dismiss-target="diaper"]');
    assert.ok(remainingDismiss);
    assert.equal(document.activeElement, remainingDismiss, "focus moved to remaining row's dismiss button");

    // A quick bounce (pointer or repeated keyboard activation) on the shifted row within 600ms is ignored.
    vi.advanceTimersByTime(150);
    await click(remainingDismiss);
    assert.ok(view.container.querySelector('[data-dismiss-target="diaper"]'), "bounced tap did not hide the next row");

    // A deliberate tap after 600ms dismisses it and moves focus to RecentList instead of body.
    vi.advanceTimersByTime(500);
    await click(remainingDismiss);
    assert.ok(view.container.querySelector('[data-testid="naptap-due-reminders"]') === null);
    const historyButton = view.container.querySelector<HTMLButtonElement>(".naptap-more");
    assert.ok(historyButton);
    assert.equal(document.activeElement, historyButton, "focus moved to RecentList instead of falling to body");

    await view.unmount();
  });
});
