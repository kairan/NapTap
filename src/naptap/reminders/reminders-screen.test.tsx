import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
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
import { failedWith, idle, ok } from "@/naptap/domain/remote.ts";
import type { EventType, LogState } from "@/naptap/domain/types.ts";
import { AppShell } from "@/naptap/shell.tsx";
import { commitState } from "@/naptap/storage/commit.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import { RemindersTestProvider } from "@/reminders/reminders-context.tsx";
import type { Reminders } from "@/reminders/use-reminders.ts";
import { RemindersScreen } from "./reminders-screen.tsx";

const nowMs = new Date(2026, 8, 28, 15, 0, 0).getTime();
const bath: EventType = { id: "t-bath", name: "Banho", icon: "bath", color: "turquoise", timed: true };
const bottle: EventType = { id: "t-bottle", name: "Biberão", icon: "bottle", color: "sky", timed: false };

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

function Harness({
  initial,
  reminders,
  failWrites = false,
  shell = false,
  onStore,
  onClose,
}: {
  initial: LogState;
  reminders: Reminders;
  failWrites?: boolean;
  shell?: boolean;
  onStore: (read: () => LogState, write: (next: LogState) => void) => void;
  onClose: () => void;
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
          if (failWrites) return false;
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
        {shell ? <AppShell /> : <RemindersScreen onClose={onClose} />}
      </RemindersTestProvider>
    </LogTestProvider>
  );
}

async function renderView(options: {
  state?: Partial<LogState>;
  reminders?: Partial<Reminders>;
  failWrites?: boolean;
  shell?: boolean;
} = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  const reminders = makeReminders(options.reminders);
  const onClose = vi.fn();
  let getStore: () => LogState = () => emptyState();
  let setOtherTab: (next: LogState) => void = () => {};

  await act(async () => {
    root.render(
      <Harness
        initial={{ ...emptyState(), eventTypes: [bath, bottle], ...options.state }}
        reminders={reminders}
        failWrites={options.failWrites}
        shell={options.shell}
        onClose={onClose}
        onStore={(read, write) => {
          getStore = read;
          setOtherTab = write;
        }}
      />,
    );
  });

  return {
    container,
    reminders,
    onClose,
    getStore: () => getStore(),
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

function wheelPick(container: HTMLElement, wheelId: string, value: number) {
  const wheel = container.querySelector(`#${wheelId}`);
  assert.ok(wheel, `wheel #${wheelId} not found`);
  const item = wheel.querySelector(`[data-value="${value}"]`);
  assert.ok(item, `wheel #${wheelId} value ${value} not found`);
  return click(item);
}

afterEach(() => {
  vi.unstubAllEnvs();
  document.body.innerHTML = "";
});

describe("Hoje Lembretes entry, orb badges and due card", () => {
  test("hides the header bell when NEXT_PUBLIC_REMINDERS is off, and opens Lembretes from Hoje when on", async () => {
    vi.stubEnv("NEXT_PUBLIC_REMINDERS", "");
    const offView = await renderView({ shell: true });
    assert.ok(offView.container.querySelector('[data-testid="naptap-reminders-open"]') === null);
    await offView.unmount();

    vi.stubEnv("NEXT_PUBLIC_REMINDERS", "1");
    const onView = await renderView({
      shell: true,
      reminders: { status: "on" },
    });
    const bellBtn = onView.container.querySelector('[data-testid="naptap-reminders-open"]');
    assert.ok(bellBtn, "header bell button renders beside the baby avatar");
    await click(bellBtn);
    assert.ok(onView.container.querySelector('[data-testid="naptap-reminders-status"]'), "Lembretes page opened");
    await onView.unmount();
  });

  test("shows due reminders above Hoje's history list and red orb bells; dismissing hides the card while keeping the orb red until a new entry", async () => {
    localStorage.clear();
    vi.stubEnv("NEXT_PUBLIC_REMINDERS", "1");
    const remindersList = [
      { target: { kind: "sleep" as const }, afterMs: 30 * MINUTE_MS, times: [] },
      { target: { kind: "custom" as const, typeId: "t-bath" }, times: ["19:00"] },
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

    const onView = await renderView({
      shell: true,
      state: { entries, reminders: remindersList },
      reminders: { status: "on" },
    });
    const dueCard = onView.container.querySelector('[data-testid="naptap-due-reminders"]');
    assert.ok(dueCard, "due reminders card renders above history list");
    assert.match(dueCard.textContent ?? "", /Sono/);
    assert.match(dueCard.textContent ?? "", /há 30min/);

    const sleepOrb = onView.container.querySelector('[data-testid="sky-orb-sleep"]');
    const breastOrb = onView.container.querySelector('[data-testid="sky-orb-breast"]');
    assert.equal(sleepOrb?.getAttribute("data-reminded"), "due", "sleep orb is due (red bell)");
    assert.equal(sleepOrb?.querySelector(".naptap-circle-bell")?.getAttribute("data-state"), "due");
    assert.equal(breastOrb?.hasAttribute("data-reminded"), false);
    const bells = [...onView.container.querySelectorAll(".naptap-circle-bell")];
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

    localStorage.clear();
    const offView = await renderView({
      shell: true,
      state: { entries, reminders: remindersList },
      reminders: { status: "off", sync: idle },
    });
    assert.equal(offView.container.querySelectorAll(".naptap-circle-bell").length, 0, "hidden when notifications are off");
    assert.ok(offView.container.querySelector('[data-testid="naptap-due-reminders"]') === null);
    await offView.unmount();
  });
});

describe("RemindersScreen status card", () => {
  test("handles off -> turnOn, on -> turnOff, checking/busy disabled, and error states", async () => {
    const offView = await renderView({ reminders: { status: "off", sync: idle } });
    const turnOnBtn = offView.container.querySelector<HTMLButtonElement>('[data-action="reminders-turn-on"]');
    assert.ok(turnOnBtn);
    assert.equal(turnOnBtn.disabled, false);
    assert.ok(turnOnBtn.classList.contains("naptap-button-primary"));
    await click(turnOnBtn);
    assert.equal((offView.reminders.turnOn as ReturnType<typeof vi.fn>).mock.calls.length, 1);
    await offView.unmount();

    const retry = vi.fn();
    const syncFailView = await renderView({
      reminders: { status: "on", sync: failedWith("failed", retry) },
    });
    const turnOffBtn = syncFailView.container.querySelector<HTMLButtonElement>('[data-action="reminders-turn-off"]');
    assert.ok(turnOffBtn);
    assert.equal(turnOffBtn.classList.contains("naptap-button-primary"), false);
    await click(turnOffBtn);
    assert.equal((syncFailView.reminders.turnOff as ReturnType<typeof vi.fn>).mock.calls.length, 1);

    const retryBtn = syncFailView.container.querySelector<HTMLButtonElement>('[data-action="reminders-retry"]');
    assert.ok(retryBtn);
    await click(retryBtn);
    assert.equal(retry.mock.calls.length, 1);
    await syncFailView.unmount();

    const fullView = await renderView({
      reminders: { status: "on", sync: failedWith("full", retry) },
    });
    assert.ok(fullView.container.querySelector('[data-action="reminders-retry"]') === null);
    assert.match(fullView.container.querySelector('[role="alert"]')?.textContent ?? "", /mais telemóveis/);
    await fullView.unmount();

    const checkingView = await renderView({ reminders: { status: "checking", sync: idle } });
    const checkingBtn = checkingView.container.querySelector<HTMLButtonElement>('[data-action="reminders-turn-on"]');
    assert.ok(checkingBtn?.disabled);
    await checkingView.unmount();

    const installView = await renderView({ reminders: { status: "needs-install", sync: idle } });
    assert.ok(installView.container.querySelector('[data-action="reminders-turn-on"]') === null);
    assert.match(installView.container.textContent ?? "", /ecrã principal/);
    await installView.unmount();
  });
});

describe("ReminderTypeForm", () => {
  test("saves an after-last interval (0–48h, no seconds) and daily times, and refuses out-of-range or duplicate inputs", async () => {
    const view = await renderView();

    await click(view.container.querySelector('[data-reminder-target="medicine"]'));
    // Instant type does not show the timer "counts from end" hint.
    await click(view.container.querySelector('[data-action="reminder-after-toggle"]'));
    assert.doesNotMatch(view.container.textContent ?? "", /fim do último/);

    // Open duration wheel: 0-48 hours and minutes, no seconds wheel.
    await click(view.container.querySelector("#reminder-after-duration"));
    assert.ok(view.container.querySelector("#reminder-after-duration-hour"));
    assert.ok(view.container.querySelector("#reminder-after-duration-minute"));
    assert.ok(view.container.querySelector("#reminder-after-duration-second") === null);

    // Pick 0h 10min (below 15min minimum) and submit -> inline refusal under the interval row, page stays open.
    await wheelPick(view.container, "reminder-after-duration-hour", 0);
    await wheelPick(view.container, "reminder-after-duration-minute", 10);
    await click(view.container.querySelector('button[type="submit"]'));
    assert.match(
      view.container.querySelector(".naptap-reminders-inline-problem")?.textContent ?? "",
      /15 minutos e 48 horas/,
    );
    assert.equal(view.getStore().reminders.length, 0);

    // Fix to 48h 00min (valid max) and add two daily times.
    await wheelPick(view.container, "reminder-after-duration-hour", 48);
    await wheelPick(view.container, "reminder-after-duration-minute", 0);

    await click(view.container.querySelector('[data-action="reminder-add-time"]'));
    await click(view.container.querySelector('[data-action="reminder-add-time"]'));
    assert.equal(view.container.querySelectorAll('[data-action="reminder-remove-time"]').length, 2);

    // Spin the second time (default 20:00) to duplicate 08:00 -> refused inline.
    await wheelPick(view.container, "reminder-time-2-hour", 8);
    await click(view.container.querySelector('button[type="submit"]'));
    assert.match(
      view.container.querySelector(".naptap-reminders-inline-problem")?.textContent ?? "",
      /quatro horas diferentes/,
    );

    // Change second time back to 20:00 and save -> closes back to Lembretes list with summary.
    await wheelPick(view.container, "reminder-time-2-hour", 20);
    await click(view.container.querySelector('button[type="submit"]'));
    assert.equal(view.getStore().reminders.length, 1);
    assert.deepEqual(view.getStore().reminders[0], {
      target: { kind: "medicine" },
      afterMs: 48 * 60 * MINUTE_MS,
      times: ["08:00", "20:00"],
    });
    assert.match(
      view.container.querySelector('[data-reminder-target="medicine"]')?.textContent ?? "",
      /Depois de 48h · 08:00, 20:00/,
    );
    await view.unmount();
  });

  test("caps daily times at four with a note, shows timer hint for sleep, and asks before discarding edits", async () => {
    const view = await renderView();

    await click(view.container.querySelector('[data-reminder-target="sleep"]'));
    await click(view.container.querySelector('[data-action="reminder-after-toggle"]'));
    assert.match(view.container.textContent ?? "", /Conta a partir do fim do último/);

    for (let i = 0; i < 4; i += 1) {
      await click(view.container.querySelector('[data-action="reminder-add-time"]'));
    }
    const addBtn = view.container.querySelector<HTMLButtonElement>('[data-action="reminder-add-time"]');
    assert.equal(addBtn?.disabled, true);
    assert.match(view.container.textContent ?? "", /Até quatro horas por dia/);

    // Back with edits opens discard question (portaled to the sky/body); Descartar leaves without saving.
    await click(view.container.querySelector('[data-action="back"]'));
    const discardBtn = document.querySelector('[data-action="discard-leave"]');
    assert.ok(discardBtn, "discard confirm opened");
    await click(discardBtn);
    assert.ok(view.container.querySelector('[data-testid="naptap-reminders-status"]'), "returned to list");
    assert.equal(view.getStore().reminders.length, 0);
    await view.unmount();
  });

  test("keeps the page open on a failed storage write, and shows GonePage when a custom type disappears in another tab", async () => {
    const failView = await renderView({ failWrites: true });
    await click(failView.container.querySelector('[data-reminder-target="diaper"]'));
    await click(failView.container.querySelector('[data-action="reminder-add-time"]'));
    await click(failView.container.querySelector('button[type="submit"]'));
    assert.match(failView.container.querySelector(".naptap-edit-dock [role='alert']")?.textContent ?? "", /Tenta outra vez/);
    await failView.unmount();

    const goneView = await renderView();
    await click(goneView.container.querySelector('[data-reminder-target="type:t-bath"]'));
    assert.match(goneView.container.querySelector("h1")?.textContent ?? "", /Banho/);
    await goneView.otherTab((state) => ({
      ...state,
      eventTypes: state.eventTypes.filter((type) => type.id !== "t-bath"),
    }));
    assert.match(goneView.container.querySelector('[role="alert"]')?.textContent ?? "", /tipo foi removido/);
    await click(goneView.container.querySelector('[data-action="back"]'));
    assert.ok(goneView.container.querySelector('[data-testid="naptap-reminders-status"]'));
    await goneView.unmount();
  });
});
