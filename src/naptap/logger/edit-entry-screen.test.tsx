import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AppShell } from "@/naptap/shell";
import { emptyState } from "@/naptap/storage/storage.ts";
import { commitState } from "@/naptap/storage/commit.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import type { LogEntry, LogState } from "@/naptap/domain/types.ts";

const nowMs = new Date(2026, 8, 28, 15, 0, 0).getTime();
// How far the real clock (readNow) runs past the shown second; 0 unless a test moves it.
let clockAheadMs = 0;
// A full phone: every write fails. False unless a test sets it, and puts it back.
let writesFail = false;
// Another tab writing the log: the screen follows it, as it follows a storage event.
let otherTab: (next: (state: LogState) => LogState) => void = () => {};

function at(hour: number, minute = 0): string {
  return new Date(2026, 8, 28, hour, minute, 0).toISOString();
}

function ReactiveSky({
  initial,
  onStore,
}: {
  initial: LogState;
  onStore: (read: () => LogState) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  useEffect(() => {
    onStore(() => storeRef.current);
  }, [onStore]);
  useEffect(() => {
    otherTab = (next) => {
      storeRef.current = next(storeRef.current);
      setStore(storeRef.current);
    };
  }, []);
  const api: LogApi = {
    now: nowMs,
    readNow: () => nowMs + clockAheadMs,
    ready: true,
    recovered: false,
    saveError: false,
    store,
    commit(recipe) {
      const save = (next: LogState) => {
        if (writesFail) return false;
        storeRef.current = next;
        setStore(next);
        return true;
      };
      return commitState(storeRef.current, recipe, save, new Date(nowMs + clockAheadMs)).outcome;
    },
  };
  return (
    <LogTestProvider value={api}>
      <AppShell />
    </LogTestProvider>
  );
}

async function openEntry(entries: LogEntry[], state: Partial<LogState> = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let getStore: () => LogState = () => emptyState();
  await act(async () => {
    root.render(
      <ReactiveSky
        initial={{ ...emptyState(), ...state, entries }}
        onStore={(read) => {
          getStore = read;
        }}
      />,
    );
  });
  // The second tab is the day, whatever language its label is in.
  await click(container.querySelectorAll("nav button")[1] ?? null);
  await click(container.querySelector(`[data-entry-id="${entries[0].id}"]`));
  return { container, root, getStore: () => getStore() };
}

function button(container: ParentNode, text: string): Element | null {
  return (
    [...container.querySelectorAll("button")].find(
      (item) => item.textContent?.trim() === text,
    ) ?? null
  );
}

function rowChip(container: ParentNode, label: string): string {
  const row = [...container.querySelectorAll(".naptap-edit-row")].find(
    (item) => item.querySelector(".naptap-edit-label")?.textContent === label,
  );
  assert.ok(row);
  return row.querySelector(".naptap-edit-shown")?.textContent?.trim() ?? "";
}

function rowValue(container: ParentNode, label: string): string {
  const row = [...container.querySelectorAll(".naptap-edit-row")].find(
    (item) => item.querySelector(".naptap-edit-label")?.textContent === label,
  );
  assert.ok(row);
  return row.querySelector(".naptap-edit-value")?.textContent?.trim() ?? "";
}

// The wheels are on a sheet over the form, closed before anything under it can be tapped.
async function closeWheels() {
  const done = document.querySelector<HTMLElement>('.naptap-pick-sheet [data-action$="-done"]');
  if (done) await act(async () => done.click());
}

// jsdom clicks and types through inert; a parent cannot reach what an open sheet covers.
async function reach(target: Element) {
  if (target.closest("[inert]")) await closeWheels();
  assert.ok(target.closest("[inert]") === null, "the target is under an open sheet");
}

async function click(target: Element | null) {
  assert.ok(target);
  await reach(target);
  await act(async () => {
    (target as HTMLElement).click();
  });
}

// Início keeps Sono and Mamada as its two big buttons; the full form is in Registar on Dia.
async function openForm(container: ParentNode, kind: "sleep" | "breast") {
  await click(container.querySelectorAll("nav button")[1] ?? null);
  await click(container.querySelector("button.naptap-fab"));
  await click(container.querySelector(`[data-action="open-form-${kind}"]`));
}

async function type(target: Element | null, value: string) {
  assert.ok(target);
  await reach(target);
  const proto =
    target instanceof dom.window.HTMLTextAreaElement
      ? dom.window.HTMLTextAreaElement.prototype
      : dom.window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  assert.ok(setter);
  await act(async () => {
    setter.call(target, value);
    target.dispatchEvent(new dom.window.Event("input", { bubbles: true }) as unknown as Event);
  });
}

// The Sky stamp is a date and two 24 hour wheels on a sheet, not one datetime input.
async function openDrum(container: ParentNode, chipId: string) {
  await closeWheels();
  const chip = container.querySelector(`#${chipId}`) as HTMLElement | null;
  assert.ok(chip);
  if (chip.getAttribute("aria-expanded") !== "true") {
    await act(async () => {
      chip.click();
    });
  }
}

async function pickOnWheel(container: ParentNode, wheelId: string, value: number) {
  const item = container.querySelector(`#${wheelId} [data-value="${value}"]`) as HTMLElement | null;
  assert.ok(item);
  await act(async () => {
    item.click();
  });
}

function wheelValue(container: ParentNode, wheelId: string): string {
  return (container.querySelector(`#${wheelId}`) as HTMLElement).getAttribute("aria-valuenow") ?? "";
}

function sleep(id: string, endedAt: string | null): LogEntry {
  return { id, kind: "sleep", startedAt: at(10), endedAt, note: "" };
}

test("tapping an entry opens the edit page", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))]);
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.ok(button(container, "Conta") === null);
  assert.equal(container.querySelector("h1")?.textContent, "Sono");
  assert.match(container.textContent ?? "", /1h/);
  await act(async () => {
    root.unmount();
  });
});

test("saving a note writes it to the entry and returns to the day", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  await type(container.querySelector("textarea"), "  woke happy  ");
  await click(button(container, "Guardar"));
  const saved = getStore().entries[0];
  assert.equal(saved.note, "woke happy");
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
  assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null);
  assert.ok(button(container, "Conta"));
  await act(async () => {
    root.unmount();
  });
});

test("a feed and a custom timer save a note typed with spaces around it trimmed", async () => {
  const entries: LogEntry[] = [
    {
      id: "b1",
      kind: "breast",
      startedAt: at(14, 40),
      endedAt: null,
      runs: [{ side: "left", startedAt: at(14, 40), endedAt: null }],
      note: "",
    },
    { id: "c1", kind: "custom", mode: "timer", typeId: "t1", startedAt: at(14, 30), endedAt: at(14, 50), note: "" },
  ];
  for (const entry of entries) {
    const { container, root, getStore } = await openEntry([entry], {
      eventTypes: [{ id: "t1", name: "Banho", icon: "bath", timed: true }],
    });
    await type(container.querySelector("textarea"), "  calma \n");
    await click(button(container, "Guardar"));
    assert.equal(getStore().entries[0].note, "calma", entry.id);
    await act(async () => {
      root.unmount();
    });
  }
});

test("leaving a changed form asks first, and Descartar keeps the entry as it was", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  await type(container.querySelector("textarea"), "changed");
  await click(container.querySelector('button[aria-label="Voltar"]'));
  assert.ok(container.querySelector('[data-action="discard-confirm"]'));
  await click(container.querySelector('[data-action="discard-leave"]'));
  assert.equal(getStore().entries[0].note, "");
  await act(async () => {
    root.unmount();
  });
});

test("Voltar over the discard sheet dismisses it and keeps the form open", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  await type(container.querySelector("textarea"), "changed");
  await click(container.querySelector('button[aria-label="Voltar"]'));
  assert.ok(container.querySelector('[data-action="discard-confirm"]'));
  // Under the sheet, so not through click(): what the page does if its Voltar is reached anyway.
  await act(async () => {
    container.querySelector<HTMLElement>('button[aria-label="Voltar"]')?.click();
  });
  assert.ok(container.querySelector('[data-action="discard-confirm"]') === null);
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.equal(container.querySelector("textarea")?.value, "changed");
  assert.equal(getStore().entries[0].note, "");
  await act(async () => {
    root.unmount();
  });
});

test("tapping outside the discard sheet keeps the form open and the changes unsaved", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  await type(container.querySelector("textarea"), "changed");
  await click(container.querySelector('button[aria-label="Voltar"]'));
  assert.ok(container.querySelector('[data-action="discard-confirm"]'));
  await click(container.querySelector(".naptap-sheet-bg"));
  assert.ok(container.querySelector('[data-action="discard-confirm"]') === null);
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.equal(container.querySelector("textarea")?.value, "changed");
  assert.equal(getStore().entries[0].note, "");
  await act(async () => {
    root.unmount();
  });
});

test("leaving an untouched form closes it without asking", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))]);
  await click(container.querySelector('button[aria-label="Voltar"]'));
  assert.ok(container.querySelector('[data-action="discard-confirm"]') === null);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
  assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("the discard sheet holds focus: the form behind is inert and Tab wraps inside it", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))]);
  await type(container.querySelector("textarea"), "changed");
  await click(container.querySelector('button[aria-label="Voltar"]'));
  const dialog = container.querySelector('[data-action="discard-confirm"]') as HTMLElement;
  assert.ok(dialog);
  // The sheet is drawn at the root of the sky, like every confirm: the page behind goes inert as
  // a whole, and the sheet and its dim stay live.
  const edit = container.querySelector('[data-testid="naptap-edit"]') as HTMLElement;
  assert.ok(edit.closest("[inert]"), "the page behind is inert");
  assert.ok(dialog.closest("[inert]") === null, "the sheet is live");
  assert.ok(!container.querySelector(".naptap-sheet-bg")?.closest("[inert]"), "the dim is live");
  const buttons = [...dialog.querySelectorAll("button")] as HTMLElement[];
  assert.equal(document.activeElement, buttons[0]);
  const forward = new window.KeyboardEvent("keydown", {
    key: "Tab",
    bubbles: true,
    cancelable: true,
  });
  await act(async () => {
    buttons[buttons.length - 1].focus();
    buttons[buttons.length - 1].dispatchEvent(forward);
  });
  assert.ok(forward.defaultPrevented);
  assert.equal(document.activeElement, buttons[0]);
  // Dismissing it gives the form back.
  await click(container.querySelector(".naptap-sheet-bg"));
  assert.ok(container.querySelector('[data-action="discard-confirm"]') === null);
  assert.equal(container.querySelectorAll("[inert]").length, 0);
  await act(async () => {
    root.unmount();
  });
});

test("the delete sheet holds focus too: form inert, Tab wraps both ways, Manter hands focus back", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))]);
  const trash = container.querySelector('button[aria-label="Remover registo"]') as HTMLElement;
  await act(async () => {
    trash.focus();
  });
  await click(trash);
  const dialog = container.querySelector('[data-action="delete-confirm"]') as HTMLElement;
  assert.ok(dialog);
  // The sheet is drawn at the root of the sky, like every confirm: the page behind goes inert as
  // a whole, and the sheet and its dim stay live.
  const edit = container.querySelector('[data-testid="naptap-edit"]') as HTMLElement;
  assert.ok(edit.closest("[inert]"), "the page behind is inert");
  assert.ok(dialog.closest("[inert]") === null, "the sheet is live");
  assert.ok(!container.querySelector(".naptap-sheet-bg")?.closest("[inert]"), "the dim is live");
  const buttons = [...dialog.querySelectorAll("button")] as HTMLElement[];
  const first = buttons[0];
  const last = buttons[buttons.length - 1];
  // Manter is the strong choice here and takes focus first.
  assert.equal(document.activeElement, first);
  assert.equal(first.getAttribute("data-action"), "delete-keep");
  const tab = (shiftKey: boolean) =>
    new window.KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
  const back = tab(true);
  await act(async () => {
    first.dispatchEvent(back);
  });
  assert.ok(back.defaultPrevented);
  assert.equal(document.activeElement, last);
  const forward = tab(false);
  await act(async () => {
    last.dispatchEvent(forward);
  });
  assert.ok(forward.defaultPrevented);
  assert.equal(document.activeElement, first);
  await click(first);
  assert.ok(container.querySelector('[data-action="delete-confirm"]') === null);
  assert.equal(container.querySelectorAll("[inert]").length, 0);
  assert.equal(document.activeElement, trash);
  await act(async () => {
    root.unmount();
  });
});

test("removing an entry needs a confirm, and Manter keeps it", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  await click(container.querySelector('button[aria-label="Remover registo"]'));
  assert.ok(container.querySelector('[data-action="delete-confirm"]'));
  const keepBtn = container.querySelector('[data-action="delete-keep"]');
  const removeBtn = container.querySelector('[data-action="delete-remove"]');
  assert.match(container.textContent ?? "", /Remover o sono das 10:00\?/);
  assert.ok(keepBtn?.classList.contains("naptap-button-primary"));
  assert.equal(removeBtn?.classList.contains("naptap-button-primary"), false);
  await click(keepBtn);
  assert.ok(container.querySelector('[data-action="delete-confirm"]') === null);
  assert.equal(getStore().entries.length, 1);
  await click(container.querySelector('button[aria-label="Remover registo"]'));
  await click(container.querySelector('[data-action="delete-remove"]'));
  assert.equal(getStore().entries.length, 0);
  // Removed from this page, so the page does not say it was removed elsewhere as it slides out.
  assert.doesNotMatch(container.textContent ?? "", /foi removido/);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
  assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("a remove the phone cannot store keeps the sheet open and says so inside it", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  await click(container.querySelector('button[aria-label="Remover registo"]'));
  writesFail = true;
  try {
    await click(container.querySelector('[data-action="delete-remove"]'));
  } finally {
    writesFail = false;
  }
  const sheet = container.querySelector('[data-action="delete-confirm"]');
  assert.ok(sheet, "the sheet stays open");
  assert.match(sheet.querySelector('[role="alert"]')?.textContent ?? "", /Tenta outra vez\./);
  assert.equal(getStore().entries.length, 1);
  // Keeping the entry clears the failure for the next time the question is asked.
  await click(container.querySelector('[data-action="delete-keep"]'));
  await click(container.querySelector('button[aria-label="Remover registo"]'));
  assert.ok(container.querySelector('[data-action="delete-confirm"] [role="alert"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("tapping outside the remove confirm keeps the entry", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  await click(container.querySelector('button[aria-label="Remover registo"]'));
  assert.ok(container.querySelector('[data-action="delete-confirm"]'));
  await click(container.querySelector(".naptap-sheet-bg"));
  assert.ok(container.querySelector('[data-action="delete-confirm"]') === null);
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.equal(getStore().entries.length, 1);
  await act(async () => {
    root.unmount();
  });
});

test("an open sleep shows Parar, which ends it and keeps the page open", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", null)]);
  await click(button(container, "Parar"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "sleep" && stored.endedAt !== null, true);
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.ok(button(container, "Parar") === null);
  assert.ok(container.querySelector("#sleep-end"));
  await act(async () => {
    root.unmount();
  });
});

// Only Date is faked, for the tap guard: it ignores a tap that undoes the one before it on the
// same button inside a short window, so a test stays inside that window or moves past it.
function fakeClock(): (ms: number) => void {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(nowMs);
  return (ms) => vi.setSystemTime(Date.now() + ms);
}

afterEach(() => {
  vi.useRealTimers();
  // A sheet is drawn into the first .sky on the page: a test that failed before unmounting must
  // not leave its app behind for the next one.
  document.body.innerHTML = "";
});

test("a double tap on Parar leaves the sleep stopped, and Retomar goes through after the window", async () => {
  const wait = fakeClock();
  const { container, root, getStore } = await openEntry([sleep("s1", null)]);
  await click(button(container, "Parar"));
  // The second tap lands on the same spot, which now reads Retomar.
  wait(120);
  await click(button(container, "Retomar"));
  const stopped = getStore().entries[0];
  assert.ok(stopped.kind === "sleep" && stopped.endedAt !== null);
  wait(700);
  await click(button(container, "Retomar"));
  const resumed = getStore().entries[0];
  assert.ok(resumed.kind === "sleep" && resumed.endedAt === null);
  await act(async () => {
    root.unmount();
  });
});

test("a double tap on a feed's running side ends the feed once, and the side resumes after the window", async () => {
  const wait = fakeClock();
  const breast: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(14, 40),
    endedAt: null,
    runs: [{ side: "left", startedAt: at(14, 40), endedAt: null }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([breast]);
  const left = () => container.querySelector('[data-side="left"]');
  await click(left());
  wait(120);
  await click(left());
  const ended = getStore().entries[0];
  assert.ok(ended.kind === "breast" && ended.endedAt !== null);
  assert.equal(ended.kind === "breast" && ended.runs.length, 1);
  wait(700);
  await click(left());
  const resumed = getStore().entries[0];
  assert.ok(resumed.kind === "breast" && resumed.endedAt === null);
  assert.equal(resumed.kind === "breast" && resumed.runs.at(-1)?.side, "left");
  await act(async () => {
    root.unmount();
  });
});

test("a double tap on a custom timer's Parar leaves it stopped", async () => {
  const wait = fakeClock();
  const custom: LogEntry = {
    id: "c2",
    kind: "custom",
    mode: "timer",
    typeId: "t2",
    startedAt: at(14, 30),
    endedAt: null,
    note: "",
  };
  const { container, root, getStore } = await openEntry([custom], {
    eventTypes: [{ id: "t2", name: "Banho", icon: "bath", timed: true }],
  });
  await click(button(container, "Parar"));
  wait(120);
  await click(button(container, "Retomar"));
  const stored = getStore().entries[0];
  assert.ok(stored.kind === "custom" && stored.mode === "timer" && stored.endedAt !== null);
  await act(async () => {
    root.unmount();
  });
});

test("a stopped sleep can be resumed, which reopens it and drops its end", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  assert.ok(button(container, "Parar") === null);
  await click(button(container, "Retomar"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "sleep" && stored.endedAt === null, true);
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.ok(button(container, "Parar"));
  assert.ok(button(container, "Retomar") === null);
  assert.ok(container.querySelector("#sleep-end") === null);
  await act(async () => {
    root.unmount();
  });
});

test("a resumed sleep shows its stand-still as Pausa and leaves it out of the time slept", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  // Asleep 10:00 to 11:00, stopped until 15:00 (the test clock), then stopped again.
  assert.equal(rowChip(container, "Pausa"), "0 s");
  await click(button(container, "Retomar"));
  await click(button(container, "Parar"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "sleep" && stored.pausedMs, 4 * 3_600_000);
  assert.equal(rowChip(container, "Pausa"), "4h");
  assert.equal(container.querySelector(".naptap-edit-big")?.textContent, "1h");
  await act(async () => {
    root.unmount();
  });
});

test("the pause on a finished sleep can be edited and saved", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(12))]);
  await openDrum(container, "sleep-pause");
  await pickOnWheel(container, "sleep-pause-minute", 20);
  assert.equal(container.querySelector(".naptap-edit-big")?.textContent, "1h 40min");
  await click(button(container, "Guardar"));
  assert.equal((getStore().entries[0] as { pausedMs?: number }).pausedMs, 20 * 60_000);
  await act(async () => {
    root.unmount();
  });
});

test("a sleep with no pick shows its start hour's kind, and a tap on that kind is saved", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(12))]);
  const pressed = () => container.querySelector('button[data-sleep-kind][aria-pressed="true"]')?.textContent;
  // From 10:00 with no pick: read as a nap here, as its row and Hoje's cards read it.
  assert.equal(pressed(), "Soneca");
  await click(container.querySelector('button[data-sleep-kind="nap"]'));
  await click(button(container, "Guardar"));
  assert.equal((getStore().entries[0] as { sleepKind?: string }).sleepKind, "nap");
  await act(async () => {
    root.unmount();
  });
});

// #206: a parent sees Soneca pressed and never taps it, so a save that stored only a tapped kind
// left the sleep with no pick while every screen showed one.
test("saving any change stores the kind the page shows", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(12))]);
  await type(container.querySelector("textarea"), "no carro");
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0] as { sleepKind?: string; note: string };
  assert.equal(stored.note, "no carro");
  assert.equal(stored.sleepKind, "nap");
  await act(async () => {
    root.unmount();
  });
});

test("a stored kind is pressed, and the other one can be picked and saved", async () => {
  const { container, root, getStore } = await openEntry([
    { id: "s1", kind: "sleep", startedAt: at(10), endedAt: at(12), sleepKind: "nap", note: "" },
  ]);
  const pressed = () => container.querySelector('button[data-sleep-kind][aria-pressed="true"]')?.textContent;
  assert.equal(pressed(), "Soneca");
  await click(container.querySelector('button[data-sleep-kind="night"]'));
  assert.equal(pressed(), "Sono noturno");
  await click(button(container, "Guardar"));
  assert.equal((getStore().entries[0] as { sleepKind?: string }).sleepKind, "night");
  await act(async () => {
    root.unmount();
  });
});

test("a stamp is picked on 24 hour wheels, whatever the phone's clock setting", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  assert.equal(container.querySelectorAll('input[type="datetime-local"]').length, 0);
  assert.equal(container.querySelectorAll('input[type="time"]').length, 0);
  assert.equal(container.querySelectorAll("select").length, 0);
  // The wheels open on a sheet on a tap, and Concluído closes it.
  assert.ok(container.querySelector("#sleep-start-hour") === null);
  await openDrum(container, "sleep-start-time");
  // The wheel draws its numbers many times over, so it can wrap round; one turn is 00 to 23.
  const hours = [
    ...new Set([...container.querySelectorAll("#sleep-start-hour [data-value]")].map((item) => item.textContent)),
  ];
  assert.equal(hours.length, 24);
  assert.equal(hours[0], "00");
  assert.equal(hours[23], "23");
  assert.equal(wheelValue(container, "sleep-start-hour"), "10");
  // 10:00 becomes 22:30 by two picks, with no AM or PM to choose.
  await pickOnWheel(container, "sleep-start-hour", 22);
  await pickOnWheel(container, "sleep-start-minute", 30);
  assert.match(rowChip(container, "Começou"), /^28 set\.$/);
  assert.equal(container.querySelector("#sleep-start-time .naptap-edit-shown")?.textContent, "22:30");
  assert.ok(getStore().entries.length === 1);
  await act(async () => {
    (container.querySelector('[data-action="sleep-start-done"]') as HTMLElement).click();
  });
  assert.ok(container.querySelector("#sleep-start-hour") === null);
  assert.equal(container.querySelector("#sleep-start-time .naptap-edit-shown")?.textContent, "22:30");
  await act(async () => {
    root.unmount();
  });
});

test("a wheel answers the arrow keys, Page keys, Home and End, and wraps round past its ends", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))]);
  await openDrum(container, "sleep-start-time");
  const wheel = container.querySelector("#sleep-start-minute") as HTMLElement;
  assert.equal(wheel.getAttribute("role"), "spinbutton");
  const press = async (key: string) => {
    await act(async () => {
      wheel.dispatchEvent(
        new dom.window.KeyboardEvent("keydown", { key, bubbles: true }) as unknown as Event,
      );
    });
  };
  assert.equal(wheelValue(container, "sleep-start-minute"), "0");
  await press("ArrowDown");
  assert.equal(wheelValue(container, "sleep-start-minute"), "1");
  await press("PageDown");
  assert.equal(wheelValue(container, "sleep-start-minute"), "6");
  await press("ArrowUp");
  assert.equal(wheelValue(container, "sleep-start-minute"), "5");
  await press("End");
  assert.equal(wheelValue(container, "sleep-start-minute"), "59");
  await press("ArrowDown");
  assert.equal(wheelValue(container, "sleep-start-minute"), "0");
  await press("ArrowUp");
  assert.equal(wheelValue(container, "sleep-start-minute"), "59");
  await press("PageDown");
  assert.equal(wheelValue(container, "sleep-start-minute"), "4");
  await press("Home");
  assert.equal(wheelValue(container, "sleep-start-minute"), "0");
  await act(async () => {
    root.unmount();
  });
});

test("a wheel that was never clicked still follows a scroll, even after a Strict Mode remount", async () => {
  const { Wheel } = await import("./drum");
  const { StrictMode } = await import("react");
  const seen: number[] = [];
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <StrictMode>
        <Wheel id="w" label="Hour" value={5} max={23} onChange={(next) => seen.push(next)} />
      </StrictMode>,
    );
  });
  const wheel = container.querySelector("#w") as HTMLElement;
  await act(async () => {
    wheel.scrollTop = 9 * 44;
    wheel.dispatchEvent(new dom.window.Event("scroll", { bubbles: true }) as unknown as Event);
  });
  assert.deepEqual(seen, [9]);
  await act(async () => {
    root.unmount();
  });
});

test("a wheel scrolled past 23 reads 00 again, and goes back to the middle once it stops", async () => {
  const { Wheel } = await import("./drum");
  const { homeIndex } = await import("./wheel-loop.ts");
  const seen: number[] = [];
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<Wheel id="w" label="Hour" value={23} max={23} onChange={(next) => seen.push(next)} />);
  });
  const wheel = container.querySelector("#w") as HTMLElement;
  assert.equal(wheel.scrollTop, homeIndex(23, 24) * 44);
  await act(async () => {
    wheel.scrollTop = (homeIndex(23, 24) + 2) * 44;
    wheel.dispatchEvent(new dom.window.Event("scroll", { bubbles: true }) as unknown as Event);
  });
  assert.deepEqual(seen, [1]);
  // Far into another copy, the wheel is put back on the same number in the middle one.
  await act(async () => {
    wheel.scrollTop = (homeIndex(5, 24) + 24 * 3) * 44;
    wheel.dispatchEvent(new dom.window.Event("scroll", { bubbles: true }) as unknown as Event);
    wheel.dispatchEvent(new dom.window.Event("scrollend") as unknown as Event);
  });
  assert.deepEqual(seen, [1, 5]);
  assert.equal(wheel.scrollTop, homeIndex(5, 24) * 44);
  await act(async () => {
    root.unmount();
  });
});

test("a short wheel lights only the copy in the band, though another copy is in view", async () => {
  const { Wheel } = await import("./drum");
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<Wheel id="w" label="Minute" value={1} max={2} onChange={() => {}} />);
  });
  const lit = container.querySelectorAll("#w .is-on");
  assert.equal(lit.length, 1);
  assert.equal(lit[0]?.getAttribute("data-value"), "1");
  await act(async () => {
    root.unmount();
  });
});

test("a long turn to a tapped value reports none of the numbers it passes, however long it takes", async () => {
  const { Wheel } = await import("./drum");
  const { homeIndex } = await import("./wheel-loop.ts");
  const seen: number[] = [];
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const render = (value: number) =>
    root.render(<Wheel id="w" label="Minute" value={value} max={59} onChange={(next) => seen.push(next)} />);
  await act(async () => {
    render(30);
  });
  const wheel = container.querySelector("#w") as HTMLElement;
  const turns: number[] = [];
  wheel.scrollTo = ((options: ScrollToOptions) => {
    turns.push(options.top ?? 0);
  }) as typeof wheel.scrollTo;
  const scrollTo = async (top: number) => {
    await act(async () => {
      wheel.scrollTop = top;
      wheel.dispatchEvent(new dom.window.Event("scroll", { bubbles: true }) as unknown as Event);
    });
  };
  // Home from 30: thirty rows the short way, which a phone takes longer than half a second over.
  await act(async () => {
    render(0);
  });
  // Thirty rows either way: it turns on, to the 00 after 59.
  const arrival = (homeIndex(30, 60) + 30) * 44;
  assert.deepEqual(turns, [arrival]);
  await new Promise((resolve) => setTimeout(resolve, 600));
  await scrollTo((homeIndex(30, 60) + 14) * 44);
  assert.deepEqual(seen, []);
  await scrollTo(arrival);
  // Arrived: the next scroll is the thumb's, and is reported.
  await scrollTo(arrival + 2 * 44);
  assert.deepEqual(seen, [2]);
  await act(async () => {
    root.unmount();
  });
});

test("the wheels hold the page still under them, and Escape and the dim keep the turn", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))]);
  const shown = () => container.querySelector("#sleep-start-time .naptap-edit-shown")?.textContent;
  const sheet = () => container.querySelector('[role="dialog"]');
  // jsdom's click moves no focus, as a real tap or Enter on the chip does.
  (container.querySelector("#sleep-start-time") as HTMLElement).focus();
  await openDrum(container, "sleep-start-time");
  assert.equal(sheet()?.querySelector("h2")?.textContent, "Começou");
  assert.ok(container.querySelector('[data-testid="naptap-edit"]')?.closest("[inert]"));
  await pickOnWheel(container, "sleep-start-hour", 9);
  await act(async () => {
    document.activeElement?.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event,
    );
  });
  // Escape answered the sheet only: the page under it did not ask about the edit.
  assert.ok(sheet() === null);
  assert.ok(container.querySelector('[role="alertdialog"]') === null);
  assert.equal(shown(), "09:00");
  assert.ok(container.querySelector('[data-testid="naptap-edit"]')?.closest("[inert]") === null);
  assert.equal(document.activeElement?.id, "sleep-start-time");
  await openDrum(container, "sleep-start-time");
  await pickOnWheel(container, "sleep-start-minute", 20);
  await click(container.querySelector("[data-modal-scrim]"));
  assert.ok(sheet() === null);
  assert.equal(shown(), "09:20");
  await act(async () => {
    root.unmount();
  });
});

test("a running sleep lets the pause be set, and keeps running when saved", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", null)]);
  assert.equal(rowChip(container, "Pausa"), "0 s");
  assert.equal(container.querySelector(".naptap-edit-big")?.textContent, "5h");
  await openDrum(container, "sleep-pause");
  await pickOnWheel(container, "sleep-pause-minute", 30);
  // Asleep 10:00 to the 15:00 clock, less the half hour.
  assert.equal(container.querySelector(".naptap-edit-big")?.textContent, "4h 30min");
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.ok(stored?.kind === "sleep" && stored.endedAt === null);
  assert.equal(stored.kind === "sleep" && stored.pausedMs, 30 * 60_000);
  await act(async () => {
    root.unmount();
  });
});

test("a pause of an hour and some seconds keeps its seconds on the closed chip", async () => {
  const entry: LogEntry = {
    id: "s1",
    kind: "sleep",
    startedAt: at(8),
    endedAt: at(11),
    pausedMs: 3_620_000,
    note: "",
  };
  const { container, root } = await openEntry([entry]);
  assert.equal(rowChip(container, "Pausa"), "1h 0min 20 s");
  await act(async () => {
    root.unmount();
  });
});

// Under the Pausa row, not in the dock: the refusal is about that row.
function pauseAlertText(container: ParentNode): string {
  return container.querySelector('.naptap-edit-card [role="alert"]')?.textContent ?? "";
}

test("a pause longer than the sleep is shown as typed, refused under its row, and not stored", async () => {
  // Asleep 10:00 to 12:00, two hours; the parent types a pause of three.
  const { container, root, getStore } = await openEntry([sleep("s1", at(12))]);
  await openDrum(container, "sleep-pause");
  await pickOnWheel(container, "sleep-pause-hour", 3);
  assert.equal(rowChip(container, "Pausa"), "3h");
  await click(button(container, "Guardar"));
  assert.equal(pauseAlertText(container), "A pausa não pode ser mais longa do que o tempo todo.");
  assert.equal(container.querySelectorAll('[role="alert"]').length, 1);
  assert.equal(rowChip(container, "Pausa"), "3h");
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.deepEqual(getStore().entries, [sleep("s1", at(12))]);
  // A pause the sleep can hold takes the message away and saves.
  await openDrum(container, "sleep-pause");
  await pickOnWheel(container, "sleep-pause-hour", 1);
  assert.equal(pauseAlertText(container), "");
  await click(button(container, "Guardar"));
  assert.equal((getStore().entries[0] as { pausedMs?: number }).pausedMs, 3_600_000);
  await act(async () => {
    root.unmount();
  });
});

test("a pause typed before the start moved later keeps its length, and Guardar refuses it", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(12))]);
  // Asleep 10:00 to 12:00, two hours; a pause of two hours, then the start moves to 11:30.
  await openDrum(container, "sleep-pause");
  await pickOnWheel(container, "sleep-pause-hour", 2);
  await openDrum(container, "sleep-start-time");
  await pickOnWheel(container, "sleep-start-hour", 11);
  await pickOnWheel(container, "sleep-start-minute", 30);
  assert.equal(rowChip(container, "Pausa"), "2h");
  await click(button(container, "Guardar"));
  assert.match(pauseAlertText(container), /A pausa não pode ser mais longa/);
  assert.deepEqual(getStore().entries, [sleep("s1", at(12))]);
  await act(async () => {
    root.unmount();
  });
});

test("a paused feed's pause past now is shown as typed, refused under its row, and not stored", async () => {
  // Fed 14:00 to 14:30 and paused since; the clock is 15:00, so a pause of 30 minutes fits.
  const paused: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(14),
    endedAt: null,
    runs: [{ side: "left", startedAt: at(14), endedAt: at(14, 30) }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([paused]);
  await openDrum(container, "breast-pause");
  await pickOnWheel(container, "breast-pause-minute", 45);
  assert.equal(rowChip(container, "Pausa"), "45min");
  await click(button(container, "Guardar"));
  assert.equal(pauseAlertText(container), "Com estes tempos, a amamentação acabaria depois de agora.");
  assert.equal(container.querySelectorAll('[role="alert"]').length, 1);
  assert.equal(rowChip(container, "Pausa"), "45min");
  assert.deepEqual(getStore().entries, [paused]);
  await openDrum(container, "breast-pause");
  await pickOnWheel(container, "breast-pause-minute", 20);
  assert.equal(pauseAlertText(container), "");
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "breast" && stored.endedAt, at(14, 50));
  await act(async () => {
    root.unmount();
  });
});

test("a finished feed's pause past now is refused under its row, and not stored", async () => {
  const fed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(14),
    endedAt: at(14, 30),
    runs: [{ side: "left", startedAt: at(14), endedAt: at(14, 30) }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([fed]);
  await openDrum(container, "breast-pause");
  await pickOnWheel(container, "breast-pause-hour", 1);
  await click(button(container, "Guardar"));
  assert.match(pauseAlertText(container), /acabaria depois de agora/);
  assert.equal(rowChip(container, "Pausa"), "1h");
  assert.deepEqual(getStore().entries, [fed]);
  await act(async () => {
    root.unmount();
  });
});

test("a stopped sleep cannot be resumed while another one is running, and says why", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11)), sleep("s2", null)]);
  const resume = button(container, "Retomar");
  assert.ok(resume, "Retomar stays where it was");
  assert.equal((resume as HTMLButtonElement).disabled, true);
  assert.match(container.querySelector(".naptap-edit-dock")?.textContent ?? "", /Já há um sono a decorrer/);
  await click(resume);
  const stopped = getStore().entries.find((entry) => entry.id === "s1");
  assert.ok(stopped?.kind === "sleep" && stopped.endedAt !== null, "a tap on it resumes nothing");
  await act(async () => {
    root.unmount();
  });
});

test("a finished mamada resumes on the side picked", async () => {
  const breast: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(14, 40),
    endedAt: at(14, 50),
    runs: [{ side: "left", startedAt: at(14, 40), endedAt: at(14, 50) }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([breast]);
  await click(button(container, "Retomar D"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "breast" && stored.endedAt === null, true);
  assert.equal(stored.kind === "breast" && stored.runs.at(-1)?.side, "right");
  assert.ok(button(container, "Terminar") === null);
  assert.ok(button(container, "Parar D"));
  await act(async () => {
    root.unmount();
  });
});

test("a finished timed custom entry resumes from its edit page", async () => {
  const custom: LogEntry = {
    id: "c2",
    kind: "custom",
    mode: "timer",
    typeId: "t2",
    startedAt: at(14, 30),
    endedAt: at(14, 45),
    note: "",
  };
  const { container, root, getStore } = await openEntry([custom], {
    eventTypes: [{ id: "t2", name: "Banho", icon: "bath", timed: true }],
  });
  await click(button(container, "Retomar"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "custom" && stored.mode === "timer" && stored.endedAt === null, true);
  assert.ok(button(container, "Parar"));
  await act(async () => {
    root.unmount();
  });
});

test("a timer of a type whose timer was turned off has no Retomar, and keeps its times", async () => {
  const custom: LogEntry = {
    id: "c2",
    kind: "custom",
    mode: "timer",
    typeId: "t2",
    startedAt: at(14, 30),
    endedAt: at(14, 45),
    note: "",
  };
  const { container, root, getStore } = await openEntry([custom], {
    eventTypes: [{ id: "t2", name: "Banho", icon: "bath", timed: false }],
  });
  assert.ok(button(container, "Retomar") === null);
  assert.deepEqual(getStore().entries, [custom]);
  await act(async () => {
    root.unmount();
  });
});

test("Parar on a running side ends the mamada, and only a paused one shows Terminar", async () => {
  const breast: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(14, 40),
    endedAt: null,
    runs: [{ side: "left", startedAt: at(14, 40), endedAt: null }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([breast]);
  assert.equal(container.querySelector("h1")?.textContent, "Amamentação");
  assert.ok(button(container, "Terminar") === null);
  await click(button(container, "Parar E"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "breast" && stored.endedAt !== null, true);
  assert.ok(container.querySelector("#breast-pause"));
  await act(async () => {
    root.unmount();
  });

  const paused: LogEntry = {
    id: "b2",
    kind: "breast",
    startedAt: at(14, 40),
    endedAt: null,
    runs: [{ side: "left", startedAt: at(14, 40), endedAt: at(14, 45) }],
    note: "",
  };
  const second = await openEntry([paused]);
  await click(button(second.container, "Terminar"));
  const ended = second.getStore().entries[0];
  assert.equal(ended.kind === "breast" && ended.endedAt !== null, true);
  await act(async () => {
    second.root.unmount();
  });
});

test("a medicine dose needs a name and an amount before it saves", async () => {
  const medicine: LogEntry = {
    id: "m1",
    kind: "medicine",
    at: at(12),
    name: "Vitamina D",
    amount: 2,
    unit: "drops",
    note: "",
  };
  const { container, root, getStore } = await openEntry([medicine]);
  await type(container.querySelector("#medicine-amount"), "");
  await click(button(container, "Guardar"));
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Indica a dose/);
  await type(container.querySelector("#medicine-amount"), "3");
  assert.ok(container.querySelector('[role="alert"]') === null);
  await type(container.querySelector("#medicine-name"), "Paracetamol");
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "medicine" && stored.name, "Paracetamol");
  assert.equal(stored.kind === "medicine" && stored.amount, 3);
  await act(async () => {
    root.unmount();
  });
});

test("saving a note on an instant entry keeps its stored time to the second", async () => {
  const stored = new Date(2026, 8, 28, 12, 0, 37, 412).toISOString();
  const diaper: LogEntry = {
    id: "d1",
    kind: "diaper",
    at: stored,
    condition: "wet",
    note: "",
  };
  const { container, root, getStore } = await openEntry([diaper]);
  await type(container.querySelector("textarea"), "ok");
  await click(button(container, "Guardar"));
  const saved = getStore().entries[0];
  assert.equal(saved.kind === "diaper" && saved.at, stored);
  await act(async () => {
    root.unmount();
  });
});

test("a diaper change is switched between wet, dirty and both", async () => {
  const diaper: LogEntry = {
    id: "d1",
    kind: "diaper",
    at: at(12),
    condition: "wet",
    note: "",
  };
  const { container, root, getStore } = await openEntry([diaper]);
  assert.equal(button(container, "Molhada")?.getAttribute("aria-pressed"), "true");
  await click(button(container, "Ambas"));
  assert.equal(button(container, "Ambas")?.getAttribute("aria-pressed"), "true");
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "diaper" && stored.condition, "both");
  await act(async () => {
    root.unmount();
  });
});

test("a health note keeps a title, and a custom entry is edited under its type name", async () => {
  const health: LogEntry = { id: "h1", kind: "health", at: at(9), title: "Febre", note: "" };
  const first = await openEntry([health]);
  await type(first.container.querySelector("#health-title"), "Tosse");
  await click(button(first.container, "Guardar"));
  const stored = first.getStore().entries[0];
  assert.equal(stored.kind === "health" && stored.title, "Tosse");
  await act(async () => {
    first.root.unmount();
  });

  const custom: LogEntry = {
    id: "c1",
    kind: "custom",
    mode: "instant",
    typeId: "t1",
    at: at(8),
    note: "",
  };
  const second = await openEntry([custom], {
    eventTypes: [{ id: "t1", name: "Biberão", icon: "bottle", timed: false }],
  });
  assert.equal(second.container.querySelector("h1")?.textContent, "Biberão");
  await act(async () => {
    second.root.unmount();
  });
});

test("a timed custom entry stops from its edit page", async () => {
  const custom: LogEntry = {
    id: "c2",
    kind: "custom",
    mode: "timer",
    typeId: "t2",
    startedAt: at(14, 30),
    endedAt: null,
    note: "",
  };
  const { container, root, getStore } = await openEntry([custom], {
    eventTypes: [{ id: "t2", name: "Banho", icon: "bath", timed: true }],
  });
  assert.equal(container.querySelector("h1")?.textContent, "Banho");
  await click(button(container, "Parar"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "custom" && stored.mode === "timer" && stored.endedAt !== null, true);
  await act(async () => {
    root.unmount();
  });
});

test("new sleep and breast open the edit form", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  let getStore: () => LogState = () => emptyState();
  await act(async () => {
    root.render(
      <ReactiveSky
        initial={emptyState()}
        onStore={(read) => {
          getStore = read;
        }}
      />,
    );
  });
  await openForm(container, "sleep");
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.ok(container.querySelector("nav") === null);
  await click(button(container, "Iniciar"));
  const started = getStore().entries.find((entry) => entry.kind === "sleep");
  assert.ok(started && started.kind === "sleep");
  assert.ok(started.endedAt === null);
  await click(container.querySelector('button[aria-label="Voltar"]'));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
  await openForm(container, "breast");
  assert.ok(button(container, "Esquerdo"));
  await click(button(container, "Esquerdo"));
  assert.ok(getStore().entries.some((entry) => entry.kind === "breast"));
  await act(async () => {
    root.unmount();
  });
});

test("after a completed left feed, BreastCreate highlights Direito as primary", async () => {
  const breast: LogEntry = {
    id: "b-done",
    kind: "breast",
    startedAt: at(13),
    endedAt: at(13, 20),
    runs: [{ side: "left", startedAt: at(13), endedAt: at(13, 20) }],
    note: "",
  };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <ReactiveSky initial={{ ...emptyState(), entries: [breast] }} onStore={() => undefined} />,
    );
  });
  await openForm(container, "breast");
  const leftBtn = button(container, "Esquerdo");
  const rightBtn = button(container, "Direito");
  assert.ok(leftBtn && rightBtn);
  assert.equal(leftBtn.classList.contains("naptap-button-primary"), false);
  assert.ok(rightBtn.classList.contains("naptap-button-primary"));
  await act(async () => {
    root.unmount();
  });
});

test("a failed sleep save keeps the note and shows retry copy", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  let blockSave = false;
  let getStore: () => LogState = () => emptyState();
  const api: LogApi = {
    now: nowMs,
    readNow: () => nowMs,
    ready: true,
    recovered: false,
    saveError: false,
    store: { ...emptyState(), entries: [sleep("s1", at(11))] },
    commit(recipe) {
      const save = (next: LogState) => {
        if (blockSave) return false;
        api.store = next;
        return true;
      };
      return commitState(getStore(), recipe, save, new Date(nowMs)).outcome;
    },
  };
  let storeRef = api.store;
  getStore = () => storeRef;
  const ReactiveFailSave = () => {
    const [store, setStore] = useState(api.store);
    useEffect(() => {
      storeRef = store;
      api.store = store;
    }, [store]);
    const failApi: LogApi = {
      ...api,
      store,
      commit(recipe) {
        const save = (next: LogState) => {
          if (blockSave) return false;
          storeRef = next;
          setStore(next);
          return true;
        };
        return commitState(storeRef, recipe, save, new Date(nowMs)).outcome;
      },
    };
    return (
      <LogTestProvider value={failApi}>
        <AppShell />
      </LogTestProvider>
    );
  };
  await act(async () => {
    root.render(<ReactiveFailSave />);
  });
  await click(container.querySelectorAll("nav button")[1] ?? null);
  await click(container.querySelector('[data-entry-id="s1"]'));
  await type(container.querySelector("textarea"), "still here");
  blockSave = true;
  await click(button(container, "Guardar"));
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Tenta outra vez\./);
  assert.equal(container.querySelector("textarea")?.value, "still here");
  assert.equal(getStore().entries[0].note, "");
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  await act(async () => {
    root.unmount();
  });
});

test("the edit page is labelled in English when the log is English", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))], { locale: "en" });
  assert.ok(container.querySelector('button[aria-label="Back"]'));
  assert.ok(container.querySelector('button[aria-label="Remove entry"]'));
  assert.ok(button(container, "Save"));
  await act(async () => {
    root.unmount();
  });
});

test("Voltar leads the header with Remover, and Guardar has the bottom dock to itself", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))]);
  const dock = container.querySelector(".naptap-edit-dock");
  const header = container.querySelector(".naptap-edit-top");
  assert.ok(dock);
  assert.ok(header);
  assert.ok(dock.querySelector('button[aria-label="Voltar"]') === null);
  assert.equal(button(dock, "Guardar")?.getAttribute("type"), "submit");
  // The dock follows the scrolling body, so it never scrolls away with the form.
  assert.equal(dock.previousElementSibling?.className, "naptap-edit-body");
  // Voltar starts the header and the trash ends it; neither is beside Guardar.
  assert.deepEqual(
    [...header.querySelectorAll("button")].map((item) => item.getAttribute("data-action")),
    ["back", "trash"],
  );
  assert.ok(dock.querySelector('[data-action="trash"]') === null);
  assert.equal(container.querySelectorAll('button[aria-label="Voltar"]').length, 1);
  await act(async () => {
    root.unmount();
  });
});

test("a form with nothing to remove has Voltar alone in the header", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  await act(async () => {
    root.render(<ReactiveSky initial={emptyState()} onStore={() => undefined} />);
  });
  await openForm(container, "sleep");
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.deepEqual(
    [...container.querySelectorAll(".naptap-edit-top button")].map((item) => item.getAttribute("data-action")),
    ["back"],
  );
  assert.ok(container.querySelector('.naptap-edit-dock button[aria-label="Voltar"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("a running mamada keeps an unused side at zero and a finished side's seconds", async () => {
  const atSec = (hour: number, minute: number, second: number) =>
    new Date(2026, 8, 28, hour, minute, second).toISOString();
  const finishedAndRunning: LogEntry = {
    id: "b-sides",
    kind: "breast",
    startedAt: at(14, 40),
    endedAt: null,
    runs: [
      { side: "left", startedAt: at(14, 40), endedAt: atSec(14, 42, 40) },
      { side: "right", startedAt: atSec(14, 59, 20), endedAt: null },
    ],
    note: "",
  };
  const open = await openEntry([finishedAndRunning]);
  // Left already stopped at 2 min 40 s. Right has been going for 40 s, so the live
  // label applies only there. The hero is the whole feed, in whole minutes.
  assert.equal(rowValue(open.container, "Esquerdo"), "2min 40 s");
  assert.equal(rowValue(open.container, "Direito"), "<1min");
  assert.equal(open.container.querySelector(".naptap-edit-big")?.textContent?.trim(), "3min");
  await act(async () => {
    open.root.unmount();
  });

  const unusedRight: LogEntry = {
    id: "b-zero",
    kind: "breast",
    startedAt: at(14, 50),
    endedAt: null,
    runs: [{ side: "left", startedAt: at(14, 50), endedAt: null }],
    note: "",
  };
  const idle = await openEntry([unusedRight]);
  assert.equal(rowValue(idle.container, "Esquerdo"), "10min");
  assert.equal(rowValue(idle.container, "Direito"), "0 s");
  await act(async () => {
    idle.root.unmount();
  });
});

test("the side picks of a running mamada dock above Voltar and Guardar", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(14, 50),
    endedAt: null,
    runs: [{ side: "left", startedAt: at(14, 50), endedAt: null }],
    note: "",
  };
  const { container, root } = await openEntry([feed]);
  const dock = container.querySelector(".naptap-edit-dock");
  assert.ok(dock);
  assert.ok(dock.querySelector(".naptap-edit-stop") === null);
  assert.equal(dock.querySelectorAll(".naptap-edit-sides [data-side]").length, 2);
  assert.ok(container.querySelector(".naptap-edit-body .naptap-edit-stop") === null);
  assert.ok(container.querySelector(".naptap-edit-body .naptap-edit-sides") === null);
  await act(async () => {
    root.unmount();
  });
});

function alertText(container: ParentNode): string {
  return container.querySelector('[role="alert"]')?.textContent ?? "";
}

test("a dose with more than two decimals is refused, not rounded", async () => {
  const medicine: LogEntry = {
    id: "m1",
    kind: "medicine",
    at: at(12),
    name: "Vitamina D",
    amount: 2,
    unit: "drops",
    note: "",
  };
  const { container, root, getStore } = await openEntry([medicine]);
  for (const bad of ["0,004", "0,555", "0.001", "0", "0,00", "1,"]) {
    await type(container.querySelector("#medicine-amount"), bad);
    await click(button(container, "Guardar"));
    assert.match(alertText(container), /Indica a dose/, bad);
    {
      const stored = getStore().entries[0];
      assert.equal(stored.kind === "medicine" && stored.amount, 2);
    }
  }
  await type(container.querySelector("#medicine-amount"), "0,55");
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "medicine" && stored.amount, 0.55);
  await act(async () => {
    root.unmount();
  });
});

test("a sleep end before its start is refused with a message, and the page stays open", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  await openDrum(container, "sleep-end-time");
  await pickOnWheel(container, "sleep-end-hour", 9);
  await click(button(container, "Guardar"));
  assert.match(alertText(container), /O fim tem de ser depois do início/);
  {
    const stored = getStore().entries[0];
    assert.equal(stored.kind === "sleep" && stored.endedAt, at(11));
  }
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  await act(async () => {
    root.unmount();
  });
});

test("a sleep start or end in the future is refused with a message", async () => {
  const { container, root, getStore } = await openEntry([sleep("s1", at(11))]);
  await openDrum(container, "sleep-end-time");
  await pickOnWheel(container, "sleep-end-hour", 16);
  await click(button(container, "Guardar"));
  assert.match(alertText(container), /A hora não pode ser no futuro/);
  {
    const stored = getStore().entries[0];
    assert.equal(stored.kind === "sleep" && stored.endedAt, at(11));
  }
  await openDrum(container, "sleep-end-time");
  await pickOnWheel(container, "sleep-end-hour", 11);
  assert.equal(alertText(container), "");
  await openDrum(container, "sleep-start-time");
  await pickOnWheel(container, "sleep-start-hour", 16);
  await click(button(container, "Guardar"));
  assert.match(alertText(container), /A hora não pode ser no futuro|O fim tem de ser/);
  {
    const stored = getStore().entries[0];
    assert.equal(stored.kind === "sleep" && stored.startedAt, at(10));
  }
  await act(async () => {
    root.unmount();
  });
});

test("an instant entry moved into the future is refused, not set to now", async () => {
  const diaper: LogEntry = { id: "d1", kind: "diaper", at: at(12), condition: "wet", note: "" };
  const { container, root, getStore } = await openEntry([diaper]);
  await openDrum(container, "diaper-at-time");
  await pickOnWheel(container, "diaper-at-hour", 16);
  await click(button(container, "Guardar"));
  assert.match(alertText(container), /A hora não pode ser no futuro/);
  {
    const stored = getStore().entries[0];
    assert.equal(stored.kind === "diaper" && stored.at, at(12));
  }
  await act(async () => {
    root.unmount();
  });
});

test("a custom timer end before its start is refused", async () => {
  const custom: LogEntry = {
    id: "c1",
    kind: "custom",
    mode: "timer",
    typeId: "t1",
    startedAt: at(10),
    endedAt: at(11),
    note: "",
  };
  const { container, root, getStore } = await openEntry([custom], {
    eventTypes: [{ id: "t1", name: "Banho", icon: "star", timed: true }],
  });
  await openDrum(container, "custom-timer-end-time");
  await pickOnWheel(container, "custom-timer-end-hour", 9);
  await click(button(container, "Guardar"));
  assert.match(alertText(container), /O fim tem de ser depois do início/);
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "custom" && stored.mode === "timer" && stored.endedAt, at(11));
  await act(async () => {
    root.unmount();
  });
});

test("a finished feed moved to a later start moves as a whole, sides and all", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: at(10, 20),
    runs: [
      { side: "left", startedAt: at(10, 0), endedAt: at(10, 5) },
      { side: "right", startedAt: at(10, 10), endedAt: at(10, 20) },
    ],
    note: "",
  };
  const { container, root, getStore } = await openEntry([feed]);
  await openDrum(container, "breast-start-time");
  await pickOnWheel(container, "breast-start-minute", 15);
  // The end follows the start before anything is saved.
  assert.match(container.querySelector("#breast-end-time")?.textContent ?? "", /10:35/);
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.ok(stored.kind === "breast");
  assert.equal(stored.startedAt, at(10, 15));
  assert.equal(stored.endedAt, at(10, 35));
  assert.deepEqual(
    stored.runs.map((run) => [run.side, run.startedAt, run.endedAt]),
    [
      ["left", at(10, 15), at(10, 20)],
      ["right", at(10, 25), at(10, 35)],
    ],
  );
  await act(async () => {
    root.unmount();
  });
});

test("a finished feed's sides are edited as lengths, and the end follows them", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: at(10, 5),
    runs: [{ side: "left", startedAt: at(10, 0), endedAt: at(10, 5) }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([feed]);
  await openDrum(container, "breast-left");
  await pickOnWheel(container, "breast-left-minute", 12);
  await openDrum(container, "breast-right");
  await pickOnWheel(container, "breast-right-minute", 4);
  assert.match(container.querySelector("#breast-end-time")?.textContent ?? "", /10:16/);
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.ok(stored.kind === "breast");
  assert.equal(stored.endedAt, at(10, 16));
  assert.deepEqual(
    stored.runs.map((run) => [run.side, run.startedAt, run.endedAt]),
    [
      ["left", at(10, 0), at(10, 12)],
      ["right", at(10, 12), at(10, 16)],
    ],
  );
  await act(async () => {
    root.unmount();
  });
});

test("a finished feed's end is typed on the same picker as the start, and sets the pause", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: at(10, 5),
    runs: [{ side: "left", startedAt: at(10, 0), endedAt: at(10, 5) }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([feed]);
  await openDrum(container, "breast-end-time");
  await pickOnWheel(container, "breast-end-minute", 20);
  assert.match(container.querySelector("#breast-end-time")?.textContent ?? "", /10:20/);
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.ok(stored.kind === "breast");
  assert.equal(stored.endedAt, at(10, 20));
  assert.deepEqual(
    stored.runs.map((run) => [run.side, run.startedAt, run.endedAt]),
    [["left", at(10, 0), at(10, 5)]],
  );
  await act(async () => {
    root.unmount();
  });
});

test("a typed end keeps its pause when the start moves, so the end follows", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: at(10, 5),
    runs: [{ side: "left", startedAt: at(10, 0), endedAt: at(10, 5) }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([feed]);
  await openDrum(container, "breast-end-time");
  await pickOnWheel(container, "breast-end-minute", 20);
  assert.equal(rowChip(container, "Pausa"), "15min");
  await openDrum(container, "breast-start-time");
  await pickOnWheel(container, "breast-start-minute", 5);
  assert.equal(rowChip(container, "Pausa"), "15min");
  assert.match(container.querySelector("#breast-end-time")?.textContent ?? "", /10:25/);
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.ok(stored.kind === "breast");
  assert.equal(stored.startedAt, at(10, 5));
  assert.equal(stored.endedAt, at(10, 25));
  assert.deepEqual(
    stored.runs.map((run) => [run.side, run.startedAt, run.endedAt]),
    [["left", at(10, 5), at(10, 10)]],
  );
  await act(async () => {
    root.unmount();
  });
});

test("editing the pause after a typed end lets the end follow the new pause", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: at(10, 5),
    runs: [{ side: "left", startedAt: at(10, 0), endedAt: at(10, 5) }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([feed]);
  await openDrum(container, "breast-end-time");
  await pickOnWheel(container, "breast-end-minute", 20);
  await openDrum(container, "breast-pause");
  await pickOnWheel(container, "breast-pause-minute", 10);
  assert.match(container.querySelector("#breast-end-time")?.textContent ?? "", /10:15/);
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.ok(stored.kind === "breast");
  assert.equal(stored.endedAt, at(10, 15));
  await act(async () => {
    root.unmount();
  });
});

test("a finished feed's end before its sides are done is refused with a message", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: at(10, 10),
    runs: [{ side: "left", startedAt: at(10, 0), endedAt: at(10, 10) }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([feed]);
  await openDrum(container, "breast-end-time");
  await pickOnWheel(container, "breast-end-minute", 5);
  await click(button(container, "Guardar"));
  assert.match(alertText(container), /O fim não pode ser antes de os lados acabarem/);
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "breast" && stored.endedAt, at(10, 10));
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  await act(async () => {
    root.unmount();
  });
});

test("a finished feed's end keeps its seconds when the shown minute is tapped again", async () => {
  const atSec = (hour: number, minute: number, second: number) =>
    new Date(2026, 8, 28, hour, minute, second).toISOString();
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: atSec(10, 12, 40),
    runs: [{ side: "left", startedAt: at(10, 0), endedAt: atSec(10, 12, 40) }],
    note: "",
  };
  const { container, root, getStore } = await openEntry([feed]);
  await openDrum(container, "breast-left");
  await pickOnWheel(container, "breast-left-minute", 13);
  // The end follows the side to 10:13:40 and shows 10:13; tapping 13 is not a change.
  await openDrum(container, "breast-end-time");
  await pickOnWheel(container, "breast-end-minute", 13);
  await click(button(container, "Guardar"));
  const stored = getStore().entries[0];
  assert.ok(stored.kind === "breast");
  assert.equal(stored.endedAt, atSec(10, 13, 40));
  await act(async () => {
    root.unmount();
  });
});

test("an end before the sides are done says so at once, not only on Guardar", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: at(10, 10),
    runs: [{ side: "left", startedAt: at(10, 0), endedAt: at(10, 10) }],
    note: "",
  };
  const { container, root } = await openEntry([feed]);
  await openDrum(container, "breast-end-time");
  await pickOnWheel(container, "breast-end-minute", 5);
  assert.match(alertText(container), /O fim não pode ser antes de os lados acabarem/);
  await pickOnWheel(container, "breast-end-minute", 12);
  assert.ok(container.querySelector('[role="alert"]') === null);
  await act(async () => {
    root.unmount();
  });
});

test("a finished feed is judged against the real clock, not the shown second", async () => {
  // The shown now stands still for up to a second; the real clock is a second ahead of it.
  clockAheadMs = 1000;
  try {
    const feed: LogEntry = {
      id: "b1",
      kind: "breast",
      startedAt: at(14, 50),
      endedAt: at(14, 55),
      runs: [{ side: "left", startedAt: at(14, 50), endedAt: at(14, 55) }],
      note: "",
    };
    const { container, root, getStore } = await openEntry([feed]);
    await openDrum(container, "breast-left");
    await pickOnWheel(container, "breast-left-minute", 10);
    await pickOnWheel(container, "breast-left-second", 1);
    await click(button(container, "Guardar"));
    const stored = getStore().entries[0];
    assert.ok(stored.kind === "breast");
    assert.equal(stored.endedAt, new Date(nowMs + 1000).toISOString());
    await act(async () => {
      root.unmount();
    });
  } finally {
    clockAheadMs = 0;
  }
});

test("an open feed's start after its first side ended is refused with a message", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(10, 0),
    endedAt: null,
    runs: [
      { side: "left", startedAt: at(10, 0), endedAt: at(10, 5) },
      { side: "right", startedAt: at(10, 10), endedAt: at(10, 20) },
    ],
    note: "",
  };
  const { container, root, getStore } = await openEntry([feed]);
  await openDrum(container, "breast-start-time");
  await pickOnWheel(container, "breast-start-minute", 15);
  await click(button(container, "Guardar"));
  assert.match(alertText(container), /não pode ser depois do fim do primeiro lado/);
  const stored = getStore().entries[0];
  assert.equal(stored.kind === "breast" && stored.startedAt, at(10, 0));
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  await act(async () => {
    root.unmount();
  });
});

test("a note saved on an instant stored ahead of the clock keeps its time and closes the page", async () => {
  // The assistant inbox may store an instant a few minutes ahead, and another device's clock
  // may run ahead. Saving the note is not a request to move it to now.
  const ahead = new Date(nowMs + 60 * 60_000).toISOString();
  const entries: LogEntry[] = [
    { id: "d1", kind: "diaper", at: ahead, condition: "wet", note: "" },
    { id: "m1", kind: "medicine", at: ahead, name: "Vitamina D", amount: 2, unit: "drops", note: "" },
    { id: "h1", kind: "health", at: ahead, title: "Febre", note: "" },
    { id: "c1", kind: "custom", mode: "instant", typeId: "t1", at: ahead, note: "" },
  ];
  for (const entry of entries) {
    const { container, root, getStore } = await openEntry([entry], {
      eventTypes: [{ id: "t1", name: "Banho", icon: "star", timed: false }],
    });
    await type(container.querySelector("textarea"), " ok\n");
    await click(button(container, "Guardar"));
    const saved = getStore().entries[0];
    assert.equal(saved.note, "ok", entry.id);
    assert.equal("at" in saved && saved.at, ahead, entry.id);
    assert.equal(alertText(container), "", entry.id);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 250));
    });
    assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null, entry.id);
    await act(async () => {
      root.unmount();
    });
  }
});

function span(id: string, from: [number, number], to: [number, number] | null): LogEntry {
  return {
    id,
    kind: "sleep",
    startedAt: at(...from),
    endedAt: to && at(...to),
    note: "",
  };
}

function overlapNote(container: ParentNode): string {
  return container.querySelector(".naptap-edit-overlap")?.textContent ?? "";
}

test("moving the start over another sleep warns, and Guardar saves the typed times", async () => {
  const { container, root, getStore } = await openEntry([
    sleep("s1", at(11)),
    span("early", [8, 0], [9, 0]),
  ]);
  assert.equal(container.querySelector(".naptap-edit-overlap")?.getAttribute("role"), "status");
  assert.equal(overlapNote(container), "");
  await openDrum(container, "sleep-start-time");
  await pickOnWheel(container, "sleep-start-hour", 8);
  await pickOnWheel(container, "sleep-start-minute", 30);
  assert.equal(overlapNote(container), "Sobrepõe-se a outro sono (08:00 – 09:00).");
  assert.equal(alertText(container), "");
  await click(button(container, "Guardar"));
  const saved = getStore().entries[0];
  assert.equal(saved.kind === "sleep" && saved.startedAt, at(8, 30));
  const other = getStore().entries[1];
  assert.equal(other.kind === "sleep" && other.endedAt, at(9));
  await act(async () => {
    root.unmount();
  });
});

test("a start that only touches another sleep's end does not warn", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11)), span("early", [8, 0], [9, 0])]);
  await openDrum(container, "sleep-start-time");
  await pickOnWheel(container, "sleep-start-hour", 9);
  await pickOnWheel(container, "sleep-start-minute", 0);
  assert.equal(overlapNote(container), "");
  await act(async () => {
    root.unmount();
  });
});

test("Retomar over a later sleep shows the warning", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11)), span("later", [12, 0], [13, 0])]);
  assert.equal(overlapNote(container), "");
  await click(button(container, "Retomar"));
  assert.ok(button(container, "Parar"));
  assert.equal(overlapNote(container), "Sobrepõe-se a outro sono (12:00 – 13:00).");
  await act(async () => {
    root.unmount();
  });
});

test("the warning names the first overlapped sleep by start time", async () => {
  const { container, root } = await openEntry([
    span("s1", [10, 0], [14, 0]),
    span("b", [12, 0], [13, 0]),
    span("a", [11, 0], [11, 30]),
  ]);
  assert.equal(overlapNote(container), "Sobrepõe-se a outro sono (11:00 – 11:30).");
  await act(async () => {
    root.unmount();
  });
});

test("an entry removed in another tab leaves the page open, saying so, with nothing to save", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))]);
  await type(container.querySelector("textarea"), "acordou a chorar");
  await act(async () => {
    otherTab((state) => ({ ...state, entries: [] }));
  });
  const page = container.querySelector('[data-testid="naptap-edit"]');
  assert.ok(page, "the page stays");
  assert.match(page.querySelector('[role="alert"]')?.textContent ?? "", /Este registo foi removido/);
  assert.ok(button(container, "Guardar") === null, "nothing left to save");
  assert.ok(container.querySelector('button[aria-label="Remover registo"]') === null, "nothing left to remove");
  await click(container.querySelector('[data-action="back"]'));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
  assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null, "Voltar leaves");
  await act(async () => {
    root.unmount();
  });
});

test("a remove question open when another tab removes the entry gives way to the page that says so", async () => {
  const { container, root } = await openEntry([sleep("s1", at(11))]);
  await click(container.querySelector('button[aria-label="Remover registo"]'));
  assert.ok(container.querySelector('[data-action="delete-confirm"]'));
  await act(async () => {
    otherTab((state) => ({ ...state, entries: [] }));
  });
  assert.ok(container.querySelector('[data-action="delete-confirm"]') === null, "the question is gone");
  assert.match(container.textContent ?? "", /Este registo foi removido/);
  await act(async () => {
    root.unmount();
  });
});

test("a finished feed waits while another feed is open, and says why", async () => {
  const finished: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: at(14, 40),
    endedAt: at(14, 50),
    runs: [{ side: "left", startedAt: at(14, 40), endedAt: at(14, 50) }],
    note: "",
  };
  const open: LogEntry = {
    id: "b2",
    kind: "breast",
    startedAt: at(14, 55),
    endedAt: null,
    runs: [{ side: "right", startedAt: at(14, 55), endedAt: null }],
    note: "",
  };
  const { container, root } = await openEntry([finished, open]);
  const sides = [...container.querySelectorAll(".naptap-edit-sides button")] as HTMLButtonElement[];
  assert.equal(sides.length, 2, "the sides stay where they were");
  assert.ok(sides.every((side) => side.disabled));
  assert.match(container.querySelector(".naptap-edit-dock")?.textContent ?? "", /Já há uma amamentação a decorrer/);
  await act(async () => {
    root.unmount();
  });
});

test("a finished custom timer waits while another of its type runs, and says why", async () => {
  const walk = { id: "walk", name: "Passeio", icon: "walk" as const, timed: true };
  const finished: LogEntry = { id: "c1", kind: "custom", mode: "timer", typeId: "walk", startedAt: at(13), endedAt: at(14), note: "" };
  const running: LogEntry = { id: "c2", kind: "custom", mode: "timer", typeId: "walk", startedAt: at(14, 30), endedAt: null, note: "" };
  const { container, root } = await openEntry([finished, running], { eventTypes: [walk] });
  const resume = button(container, "Retomar") as HTMLButtonElement | null;
  assert.ok(resume, "Retomar stays where it was");
  assert.equal(resume.disabled, true);
  assert.match(container.querySelector(".naptap-edit-dock")?.textContent ?? "", /Já há outro deste tipo a decorrer/);
  await act(async () => {
    root.unmount();
  });
});

// One primary per screen. The state's own action (Parar, Terminar) leads while a timer
// runs or a feed is paused; on a finished entry Guardar leads and Retomar steps back.
test("a logger dock holds one primary button in every timer state", async () => {
  const walk = { id: "walk", name: "Passeio", icon: "walk" as const, timed: true };
  const run = (side: "left" | "right", from: number, to: number | null) => ({
    side,
    startedAt: at(14, from),
    endedAt: to === null ? null : at(14, to),
  });
  const cases: { name: string; entry: LogEntry; primary: string }[] = [
    { name: "running sleep", entry: sleep("s1", null), primary: "Parar" },
    { name: "finished sleep", entry: sleep("s1", at(11)), primary: "Guardar" },
    {
      name: "running feed",
      entry: { id: "b1", kind: "breast", startedAt: at(14, 40), endedAt: null, runs: [run("left", 40, null)], note: "" },
      primary: "Guardar",
    },
    {
      name: "paused feed",
      entry: { id: "b1", kind: "breast", startedAt: at(14, 40), endedAt: null, runs: [run("left", 40, 45)], note: "" },
      primary: "Terminar",
    },
    {
      name: "finished feed",
      entry: { id: "b1", kind: "breast", startedAt: at(14, 40), endedAt: at(14, 45), runs: [run("left", 40, 45)], note: "" },
      primary: "Guardar",
    },
    {
      name: "running custom timer",
      entry: { id: "c1", kind: "custom", mode: "timer", typeId: "walk", startedAt: at(14), endedAt: null, note: "" },
      primary: "Parar",
    },
    {
      name: "finished custom timer",
      entry: { id: "c1", kind: "custom", mode: "timer", typeId: "walk", startedAt: at(13), endedAt: at(14), note: "" },
      primary: "Guardar",
    },
  ];
  for (const { name, entry, primary } of cases) {
    const { container, root } = await openEntry([entry], { eventTypes: [walk] });
    const primaries = [...container.querySelectorAll(".naptap-edit-dock .naptap-button-primary")].map(
      (button) => button.textContent?.trim() ?? "",
    );
    assert.deepEqual(primaries, [primary], name);
    await act(async () => {
      root.unmount();
    });
    document.body.innerHTML = "";
  }
});
