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
import { t } from "@/naptap/i18n.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import { commitState } from "@/naptap/storage/commit.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import type { LogEntry, LogState, EventType } from "@/naptap/domain/types.ts";

const nowMs = new Date(2026, 8, 28, 15, 0, 0).getTime();
// The shown and real now; a test may move it and puts it back.
let currentNow = nowMs;

const bottle: EventType = { id: "t1", name: "Biberão", icon: "bottle", timed: false };
const bath: EventType = { id: "t2", name: "Banho", icon: "bath", timed: true };

/** Another tab saves the log. `seen` is false while this tab has not heard of it yet. */
type Adopt = (change: (state: LogState) => LogState, seen: boolean) => void;

function ReactiveSky({
  initial,
  failWrites,
  onStore,
  onAdopt,
}: {
  initial: LogState;
  failWrites: boolean;
  onStore: (read: () => LogState) => void;
  onAdopt: (adopt: Adopt) => void;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  const [saveError, setSaveError] = useState(false);
  useEffect(() => {
    onStore(() => storeRef.current);
    onAdopt((change, seen) => {
      storeRef.current = change(storeRef.current);
      if (seen) setStore(storeRef.current);
    });
  }, [onStore, onAdopt]);
  const api: LogApi = {
    now: currentNow,
    readNow: () => currentNow,
    ready: true,
    recovered: false,
    saveError,
    store,
    commit(recipe) {
      const save = (next: LogState) => {
        if (failWrites) {
          setSaveError(true);
          return false;
        }
        storeRef.current = next;
        setStore(next);
        return true;
      };
      const { state, outcome } = commitState(storeRef.current, recipe, save, new Date(currentNow));
      // As the real store does: a commit reads the log another tab saved, and shows it.
      setStore(state);
      return outcome;
    },
  };
  return (
    <LogTestProvider value={api}>
      <AppShell />
    </LogTestProvider>
  );
}

async function renderSky(state: Partial<LogState> = {}, failWrites = false) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  let getStore: () => LogState = () => emptyState();
  let adopt: Adopt = () => {};
  await act(async () => {
    root.render(
      <ReactiveSky
        initial={{ ...emptyState(), ...state }}
        failWrites={failWrites}
        onStore={(read) => {
          getStore = read;
        }}
        onAdopt={(next) => {
          adopt = next;
        }}
      />,
    );
  });
  return {
    container,
    getStore: () => getStore(),
    fromAnotherTab: (change: (state: LogState) => LogState, seen = true) => act(async () => adopt(change, seen)),
    unmount: () =>
      act(async () => {
        root.unmount();
      }),
  };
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

// Início keeps Sono and Mamada as its two big buttons; the full form is in Registar, on Dia and Hoje.
async function openForm(container: ParentNode, kind: "sleep" | "breast") {
  await click(container.querySelectorAll("nav button")[1] ?? null);
  await click(container.querySelector("button.naptap-fab"));
  await click(container.querySelector(`[data-action="open-form-${kind}"]`));
}

function byText(container: ParentNode, text: string): Element | null {
  return (
    [...container.querySelectorAll("button")].find(
      (item) => item.textContent?.trim() === text,
    ) ?? null
  );
}

/** An activity on Hoje by its name alone: the time under it is a description. */
function tileNamed(container: ParentNode, name: string): Element | null {
  const label = [...container.querySelectorAll(".naptap-tile-label")].find((item) => item.textContent === name);
  return label?.closest("button") ?? null;
}

function byLabel(container: ParentNode, label: string): Element | null {
  return container.querySelector(`button[aria-label="${label}"]`);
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

async function setStamp(container: ParentNode, id: string, local: string) {
  const [day, time] = local.split("T");
  await type(container.querySelector(`#${id}`), day);
  const [hour, minute] = time.split(":");
  await openDrum(container, `${id}-time`);
  await pickOnWheel(container, `${id}-hour`, Number(hour));
  await pickOnWheel(container, `${id}-minute`, Number(minute));
}

function endedAt(entry: LogEntry | undefined): string | null | undefined {
  if (!entry) return undefined;
  if (entry.kind === "sleep" || entry.kind === "breast") return entry.endedAt;
  if (entry.kind === "custom" && entry.mode === "timer") return entry.endedAt;
  return undefined;
}

function assertSkyPage(container: ParentNode) {
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  assert.ok(container.querySelector("nav") === null);
}

async function waitForClose() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });
}

const kinds = [
  {
    name: "sleep",
    open: (c: ParentNode) => openForm(c, "sleep"),
    title: /Sono/,
  },
  {
    name: "breast",
    open: (c: ParentNode) => openForm(c, "breast"),
    title: /Amamentação/,
  },
  {
    name: "health",
    open: (c: ParentNode) => click(byLabel(c, t("pt", "health.title"))),
    title: /Saúde/,
  },
  {
    name: "medicine",
    open: (c: ParentNode) => click(byLabel(c, t("pt", "orb.medicine"))),
    title: /Remédio/,
  },
  {
    name: "diaper",
    open: async (c: ParentNode) => {
      await click(c.querySelector('[data-testid="sky-orb-diaper"]'));
      await click(byText(c, t("pt", "action.fullForm")));
    },
    title: /Fralda/,
  },
  {
    name: "instant custom",
    open: (c: ParentNode) => click(byText(c, "Biberão")),
    title: /Biberão/,
  },
];

for (const kind of kinds) {
  test(`starting ${kind.name} from Início opens the new-entry page`, async () => {
    const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle, bath] });
    await kind.open(container);
    assertSkyPage(container);
    assert.match(container.textContent ?? "", kind.title);
    assert.equal(getStore().entries.length, 0);
    await unmount();
  });
}

for (const [tab, name] of ["Hoje", "Dia"].entries()) {
  test(`the + sheet on ${name} opens the Sky page for every kind`, async () => {
    for (const [index, label] of ["Sono", "Amamentação", "Fralda", "Remédio", "Saúde"].entries()) {
      const { container, unmount } = await renderSky();
      await click(container.querySelectorAll("nav button")[tab] ?? null);
      await click(container.querySelector("button.naptap-fab"));
      // The sheet's screen says so on its root, which is what hides the tab bar.
      assert.ok(container.querySelector(".is-open-sheet .naptap-sheet"));
      const items = [...container.querySelectorAll(".naptap-sheet button")];
      assert.equal(items[index]?.textContent?.trim(), label);
      await click(items[index] ?? null);
      assertSkyPage(container);
      await unmount();
    }
  });
}

// Only Date is faked: a button that flips in place ignores a different tap on it inside a short
// window (the bounce of a double tap), so a test moves the clock past it, or stays inside it.
function fakeClock(): (ms: number) => void {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(nowMs);
  return (ms) => vi.setSystemTime(Date.now() + ms);
}

afterEach(() => {
  vi.useRealTimers();
});

test("a double tap on Iniciar starts the sleep once and leaves it running", async () => {
  const wait = fakeClock();
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "sleep");
  await click(container.querySelector('[data-action="start-sleep"]'));
  // The edit page takes over, with Parar where Iniciar was.
  wait(120);
  await click(byText(container, "Parar"));
  assert.equal(getStore().entries.length, 1);
  assert.ok(endedAt(getStore().entries[0]) === null);
  await unmount();
});

test("a double tap on a side starts the feed once and leaves it running", async () => {
  const wait = fakeClock();
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "breast");
  await click(container.querySelector('[data-side="left"]'));
  wait(120);
  await click(container.querySelector('[data-side="left"]'));
  const [entry] = getStore().entries;
  assert.ok(entry.kind === "breast" && entry.endedAt === null && entry.runs.length === 1);
  await unmount();
});

test("a sleep starts from Iniciar and stays on the Sky page, in lavender, after Parar", async () => {
  const wait = fakeClock();
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "sleep");
  assert.ok(container.querySelector(".naptap-edit-icon.naptap-kind-sleep"));
  assert.ok(container.querySelector(".naptap-edit-icon .naptap-glyph-sleep svg.lucide-moon"));
  await click(container.querySelector('[data-action="start-sleep"]'));
  const [started] = getStore().entries;
  assert.equal(started.kind, "sleep");
  assert.ok(endedAt(started) === null);
  assertSkyPage(container);
  assert.ok(byText(container, "Parar"));
  wait(700);
  await click(byText(container, "Parar"));
  assert.equal(typeof endedAt(getStore().entries[0]), "string");
  assertSkyPage(container);
  assert.equal(getStore().entries.length, 1);
  await unmount();
});

test("Iniciar near the night's hour starts the night, whatever the typed start would be", async () => {
  const at = (hour: number, minute: number, day = 28) => new Date(2026, 8, day, hour, minute).toISOString();
  const sleep = (id: string, startedAt: string, endedAt: string): LogEntry => ({
    id,
    kind: "sleep",
    startedAt,
    endedAt,
    note: "",
  });
  currentNow = new Date(2026, 8, 28, 17, 43).getTime();
  try {
    const { container, getStore, unmount } = await renderSky({
      baby: { name: "Isaac", birthDate: "2026-02-01" },
      entries: [
        sleep("night", at(19, 30, 27), at(6, 8)),
        sleep("nap-1", at(8, 43), at(9, 58)),
        sleep("nap-2", at(13, 13), at(14, 28)),
      ],
    });
    await openForm(container, "sleep");
    const night = () => byText(container, t("pt", "sleep.kind.night"))?.getAttribute("aria-pressed");
    assert.equal(night(), "true");
    await setStamp(container, "sleep-start", "2026-09-28T15:10");
    assert.equal(night(), "false");
    await click(container.querySelector('[data-action="start-sleep"]'));
    const started = getStore().entries.find((entry) => entry.kind === "sleep" && entry.endedAt === null);
    assert.ok(started?.kind === "sleep");
    assert.equal(started.sleepKind, "night");
    await unmount();
  } finally {
    currentNow = nowMs;
  }
});

test("a breast session starts on a side, switches side and ends with Parar on the running side", async () => {
  const wait = fakeClock();
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "breast");
  assert.equal(container.querySelectorAll('[data-side]').length, 2);
  await click(container.querySelector('[data-side="left"]'));
  assertSkyPage(container);
  let [entry] = getStore().entries;
  assert.equal(entry.kind, "breast");
  assert.deepEqual(
    entry.kind === "breast" ? entry.runs.map((run) => [run.side, run.endedAt === null]) : [],
    [["left", true]],
  );
  await click(container.querySelector('[data-side="right"]'));
  entry = getStore().entries[0];
  assert.deepEqual(
    entry.kind === "breast" ? entry.runs.map((run) => [run.side, run.endedAt === null]) : [],
    [
      ["left", false],
      ["right", true],
    ],
  );
  // Parar on the running side ends the feed, so there is no separate Terminar.
  assert.ok(byText(container, "Terminar") === null);
  wait(700);
  await click(container.querySelector('[data-side="right"]'));
  entry = getStore().entries[0];
  assert.equal(typeof endedAt(entry), "string");
  assert.equal(getStore().entries.length, 1);
  await unmount();
});

test("a breast side button ends the feed from the running side", async () => {
  const wait = fakeClock();
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "breast");
  await click(container.querySelector('[data-side="right"]'));
  wait(700);
  await click(container.querySelector('[data-side="right"]'));
  const [entry] = getStore().entries;
  assert.equal(entry.kind === "breast" ? entry.runs[0].endedAt !== null : false, true);
  await unmount();
});

test("a medicine dose needs a name and an amount, and saves with its unit and note", async () => {
  const { container, getStore, unmount } = await renderSky();
  await click(byLabel(container, t("pt", "orb.medicine")));
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /nome/);
  await type(container.querySelector('[data-field="medicine-name"]'), "Vitamina D");
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /dose/);
  await type(container.querySelector('[data-field="medicine-amount"]'), "2,5");
  const unit = container.querySelector("select.naptap-edit-unit") as HTMLSelectElement | null;
  assert.ok(unit);
  await act(async () => {
    unit.value = "ml";
    unit.dispatchEvent(new dom.window.Event("change", { bubbles: true }) as unknown as Event);
  });
  await type(container.querySelector("textarea"), "  with food  ");
  await click(byText(container, "Guardar"));
  const [saved] = getStore().entries;
  assert.equal(saved.kind, "medicine");
  if (saved.kind === "medicine") {
    assert.equal(saved.name, "Vitamina D");
    assert.equal(saved.amount, 2.5);
    assert.equal(saved.unit, "ml");
    assert.equal(saved.note, "with food");
    assert.equal(saved.at, new Date(2026, 8, 28, 15).toISOString());
  }
  await unmount();
});

test("a diaper change needs a condition and can be back-dated", async () => {
  const { container, getStore, unmount } = await renderSky();
  await click(container.querySelector('[data-testid="sky-orb-diaper"]'));
  await click(byText(container, "Mais detalhes"));
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.ok(container.querySelector('[role="alert"]'));
  await click(byText(container, t("pt", "diaper.both")));
  await setStamp(container, "diaper-at", "2026-09-28T14:10");
  await click(byText(container, "Guardar"));
  const [saved] = getStore().entries;
  assert.equal(saved.kind, "diaper");
  if (saved.kind === "diaper") {
    assert.equal(saved.condition, "both");
    assert.equal(saved.at, new Date(2026, 8, 28, 14, 10).toISOString());
  }
  await unmount();
});

test("a health entry needs a title or a note", async () => {
  const { container, getStore, unmount } = await renderSky();
  await click(byLabel(container, t("pt", "health.title")));
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.ok(container.querySelector('[role="alert"]'));
  await type(container.querySelector('[data-field="health-title"]'), "Febre");
  await click(byText(container, "Guardar"));
  const [saved] = getStore().entries;
  assert.equal(saved.kind === "health" ? saved.title : "", "Febre");
  await unmount();
});

test("an instant custom entry saves under its type with a note", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bottle] });
  await click(byText(container, "Biberão"));
  await type(container.querySelector("textarea"), " 120 ml\n");
  await click(byText(container, "Guardar"));
  const [saved] = getStore().entries;
  assert.equal(saved.kind, "custom");
  if (saved.kind === "custom") {
    assert.equal(saved.typeId, "t1");
    assert.equal(saved.mode, "instant");
    assert.equal(saved.note, "120 ml");
  }
  await unmount();
});

test("a type with Montante asks for an amount, refuses a bad one, and shows it on the row", async () => {
  const measured: EventType = { ...bottle, amount: true };
  const { container, getStore, unmount } = await renderSky({ eventTypes: [measured] });
  await click(byText(container, "Biberão"));
  const amount = container.querySelector('[data-field="custom-amount"]');
  assert.ok(amount);
  await type(amount, "1,005");
  await click(byText(container, "Guardar"));
  assert.match(container.querySelector(".naptap-edit-problem")?.textContent ?? "", /montante acima de 0/);
  assert.equal(getStore().entries.length, 0);
  // Too large is refused too, and the message names the limit it broke.
  await type(amount, "15000");
  await click(byText(container, "Guardar"));
  assert.match(container.querySelector(".naptap-edit-problem")?.textContent ?? "", /até 10 000/);
  assert.equal(getStore().entries.length, 0);
  await type(amount, "120,5");
  await click(byText(container, "Guardar"));
  const [saved] = getStore().entries;
  assert.deepEqual(saved?.kind === "custom" ? saved.amount : null, { value: 120.5, unit: "ml" });
  await waitForClose();
  assert.match(container.querySelector(".naptap-list .naptap-item.naptap-kind-custom")?.textContent ?? "", /120\.5 ml/);
  await unmount();
});

test("a type without Montante has no amount field", async () => {
  const { container, unmount } = await renderSky({ eventTypes: [bottle] });
  await click(byText(container, "Biberão"));
  assert.ok(container.querySelector('[data-field="custom-amount"]') === null);
  await unmount();
});

test("a timed custom orb opens a panel that starts and stops it, and stays open", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bath] });
  const orb = () => tileNamed(container, "Banho");
  const panel = () => container.querySelector('[data-testid="sky-custom-panel"]');
  assert.ok(panel() === null);
  await click(orb());
  assert.ok(panel());
  assert.equal(orb()?.getAttribute("aria-expanded"), "true");
  assert.equal(getStore().entries.length, 0);
  assert.ok(byText(panel() ?? container, "Mais detalhes"));
  await click(byText(panel() ?? container, "Iniciar"));
  const [started] = getStore().entries;
  assert.equal(started.kind, "custom");
  assert.ok(endedAt(started) === null);
  assert.ok(panel());
  assert.ok(orb()?.hasAttribute("data-running"));
  // The list shows the running timer at once, with its seconds and a round stop button.
  const row = container.querySelector(".naptap-list .naptap-item.naptap-kind-custom");
  assert.ok(row);
  assert.match(row.textContent ?? "", /Banho/);
  assert.match(row.querySelector(".naptap-item-value")?.textContent ?? "", /\d s$/);
  await click(row.querySelector('[data-action="stop-timer"]'));
  const [stopped] = getStore().entries;
  assert.equal(typeof endedAt(stopped), "string");
  assert.equal(getStore().entries.length, 1);
  assert.ok(container.querySelector('.naptap-list .naptap-item.naptap-kind-custom [data-action="stop-timer"]') === null);
  assert.ok(panel());
  assert.ok(byText(panel() ?? container, "Iniciar"));
  assert.ok(!orb()?.hasAttribute("data-running"));
  // A second tap on the orb closes the panel.
  await click(orb());
  assert.ok(panel() === null);
  await unmount();
});

test("before a timed custom entry starts, Mais detalhes opens a page to type a past one", async () => {
  const measured: EventType = { ...bath, amount: true };
  const { container, getStore, unmount } = await renderSky({ eventTypes: [measured] });
  await click(byText(container, "Banho"));
  await click(byText(container.querySelector('[data-testid="sky-custom-panel"]') ?? container, "Mais detalhes"));
  assertSkyPage(container);
  assert.ok(container.querySelector('[data-action="start-custom-timer"]'));
  // Nothing typed yet: Guardar refuses and says why, so a stray tap logs nothing.
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Muda uma hora/);
  await setStamp(container, "custom-timer-start", "2026-09-28T12:10");
  await setStamp(container, "custom-timer-end", "2026-09-28T12:40");
  await type(container.querySelector('[data-field="custom-amount"]'), "40");
  await type(container.querySelector("textarea"), "morno  ");
  await click(byText(container, "Guardar"));
  const [entry] = getStore().entries;
  assert.ok(entry?.kind === "custom" && entry.mode === "timer");
  assert.equal(entry.startedAt, new Date(2026, 8, 28, 12, 10).toISOString());
  assert.equal(entry.endedAt, new Date(2026, 8, 28, 12, 40).toISOString());
  assert.deepEqual(entry.amount, { value: 40, unit: "ml" });
  assert.equal(entry.note, "morno");
  await unmount();
});

test("a past timed custom entry that ends after now is refused with a message", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bath] });
  await click(byText(container, "Banho"));
  await click(byText(container.querySelector('[data-testid="sky-custom-panel"]') ?? container, "Mais detalhes"));
  await setStamp(container, "custom-timer-end", "2026-09-28T16:30");
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.match(container.querySelector(".naptap-edit-problem")?.textContent ?? "", new RegExp(t("pt", "form.timeFuture")));
  await unmount();
});

test("a past timed custom entry that ends on the minute it starts is refused", async () => {
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bath] });
  await click(byText(container, "Banho"));
  await click(byText(container.querySelector('[data-testid="sky-custom-panel"]') ?? container, "Mais detalhes"));
  await setStamp(container, "custom-timer-start", "2026-09-28T14:10");
  await setStamp(container, "custom-timer-end", "2026-09-28T14:10");
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.match(container.querySelector(".naptap-edit-problem")?.textContent ?? "", new RegExp(t("pt", "form.endBeforeStart")));
  await unmount();
});

test("while a timed custom entry runs, Mais detalhes opens its edit page", async () => {
  const { container, unmount } = await renderSky({ eventTypes: [bath] });
  await click(byText(container, "Banho"));
  await click(byText(container.querySelector('[data-testid="sky-custom-panel"]') ?? container, "Iniciar"));
  await click(byText(container.querySelector('[data-testid="sky-custom-panel"]') ?? container, "Mais detalhes"));
  assertSkyPage(container);
  assert.match(container.textContent ?? "", /Banho/);
  assert.ok(container.querySelector('[data-action="trash"]'));
  await unmount();
});

test("with two timed types, only the open one's tile points at the panel", async () => {
  const walk: EventType = { id: "t3", name: "Passeio", icon: "star", timed: true };
  const { container, unmount } = await renderSky({ eventTypes: [bath, walk] });
  await click(byText(container, "Banho"));
  const panel = container.querySelector('[data-testid="sky-custom-panel"]');
  assert.ok(panel);
  assert.equal(byText(container, "Banho")?.getAttribute("aria-controls"), panel.id);
  assert.equal(byText(container, "Banho")?.getAttribute("aria-expanded"), "true");
  assert.ok(byText(container, "Passeio")?.getAttribute("aria-controls") === null);
  assert.equal(byText(container, "Passeio")?.getAttribute("aria-expanded"), "false");
  await unmount();
});

const runningSleep: LogEntry = {
  id: "s1",
  kind: "sleep",
  startedAt: new Date(2026, 8, 28, 14).toISOString(),
  endedAt: null,
  note: "",
};

test("the + while a sleep runs logs another that ended, and leaves the running one alone", async () => {
  const { container, getStore, unmount } = await renderSky({ entries: [runningSleep] });
  await openForm(container, "sleep");
  assertSkyPage(container);
  // Nothing to start or stop here: the dock says why, and Guardar is the primary.
  assert.ok(byText(container, "Parar") === null);
  assert.ok(container.querySelector('[data-action="start-sleep"]') === null);
  assert.equal(container.querySelector(".naptap-dock-note")?.textContent, t("pt", "form.sleepRunningNew"));
  assert.ok(byText(container, "Guardar")?.classList.contains("naptap-button-primary"));
  // It opens on the hour before the running one, so nothing overlaps until the parent types it.
  assert.equal(container.querySelector(".naptap-edit-overlap[role=status]")?.textContent, "");
  await click(byText(container, "Guardar"));
  assert.equal(container.querySelector('[role="alert"]')?.textContent, t("pt", "form.untouchedPast"));
  await setStamp(container, "sleep-start", "2026-09-28T12:10");
  await click(byText(container, "Guardar"));
  const [running, saved] = getStore().entries;
  assert.equal(running, runningSleep);
  assert.ok(saved?.kind === "sleep");
  assert.equal(saved.startedAt, new Date(2026, 8, 28, 12, 10).toISOString());
  assert.equal(saved.endedAt, runningSleep.startedAt);
  await unmount();
});

test("the + while a feed runs logs another that ended where that one started", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: new Date(2026, 8, 28, 14, 50).toISOString(),
    endedAt: null,
    runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 14, 50).toISOString(), endedAt: null }],
    note: "",
  };
  const { container, getStore, unmount } = await renderSky({ entries: [feed] });
  await openForm(container, "breast");
  assert.ok(container.querySelector("[data-side]") === null);
  assert.equal(container.querySelector(".naptap-dock-note")?.textContent, t("pt", "form.feedRunningNew"));
  await openDrum(container, "breast-left");
  await pickOnWheel(container, "breast-left-minute", 6);
  await click(byText(container, "Guardar"));
  const [running, saved] = getStore().entries;
  assert.equal(running, feed);
  assert.ok(saved?.kind === "breast");
  assert.equal(saved.startedAt, new Date(2026, 8, 28, 14, 44).toISOString());
  assert.equal(saved.endedAt, feed.startedAt);
  await unmount();
});

test("the + while a custom timer runs logs another of its type that ended", async () => {
  const timer: LogEntry = {
    id: "c1",
    kind: "custom",
    mode: "timer",
    typeId: bath.id,
    startedAt: new Date(2026, 8, 28, 14, 30).toISOString(),
    endedAt: null,
    note: "",
  };
  const { container, getStore, unmount } = await renderSky({ eventTypes: [bath], entries: [timer] });
  await click(container.querySelector("button.naptap-fab"));
  await click(byText(container.querySelector(".naptap-sheet") ?? container, "Banho"));
  assert.ok(container.querySelector('[data-action="start-custom-timer"]') === null);
  assert.equal(container.querySelector(".naptap-dock-note")?.textContent, t("pt", "form.timerRunningNew"));
  await setStamp(container, "custom-timer-start", "2026-09-28T14:10");
  await click(byText(container, "Guardar"));
  const [running, saved] = getStore().entries;
  assert.equal(running, timer);
  assert.ok(saved?.kind === "custom" && saved.mode === "timer");
  assert.equal(saved.startedAt, new Date(2026, 8, 28, 14, 10).toISOString());
  assert.equal(saved.endedAt, timer.startedAt);
  await unmount();
});

test("a sleep another tab starts leaves the new form and what was typed in it", async () => {
  const { container, getStore, fromAnotherTab, unmount } = await renderSky();
  await openForm(container, "sleep");
  await type(container.querySelector("textarea"), "no carro");
  await fromAnotherTab((state) => ({ ...state, entries: [...state.entries, runningSleep] }));
  assert.equal((container.querySelector("textarea") as HTMLTextAreaElement | null)?.value, "no carro");
  assert.ok(container.querySelector('[data-action="start-sleep"]') === null);
  await click(byText(container, "Guardar"));
  assert.deepEqual(getStore().entries.map((entry) => entry.note), ["", "no carro"]);
  await unmount();
});

test("Iniciar on a sleep another tab just started keeps the form, the note typed and the other sleep", async () => {
  const { container, getStore, fromAnotherTab, unmount } = await renderSky();
  await openForm(container, "sleep");
  await click(byText(container, "Guardar"));
  assert.ok(container.querySelector('[role="alert"]'));
  await type(container.querySelector("textarea"), "no carro");
  await click(container.querySelector('button[data-sleep-kind="nap"]'));
  await fromAnotherTab((state) => ({ ...state, entries: [...state.entries, runningSleep] }), false);
  await click(container.querySelector('[data-action="start-sleep"]'));
  assert.deepEqual(getStore().entries, [runningSleep]);
  assert.equal((container.querySelector("textarea") as HTMLTextAreaElement | null)?.value, "no carro");
  assert.equal(container.querySelector(".naptap-dock-note")?.textContent, t("pt", "form.sleepRunningNew"));
  await unmount();
});

test("a running sleep stopped in another tab gives Iniciar back, and it starts one", async () => {
  const { container, getStore, fromAnotherTab, unmount } = await renderSky({ entries: [runningSleep] });
  await openForm(container, "sleep");
  assert.ok(container.querySelector('[data-action="start-sleep"]') === null);
  const stopped = { ...runningSleep, endedAt: new Date(2026, 8, 28, 14, 40).toISOString() } as LogEntry;
  await fromAnotherTab((state) => ({ ...state, entries: [stopped] }));
  assert.ok(container.querySelector(".naptap-dock-note") === null);
  await click(container.querySelector('[data-action="start-sleep"]'));
  assert.equal(getStore().entries.length, 2);
  assert.ok(endedAt(getStore().entries[1]) === null);
  // The page is now the edit page of the one it started.
  assert.ok(byText(container, "Parar"));
  await unmount();
});

test("Iniciar on a custom timer another tab just started leaves that timer and the form", async () => {
  const timer: LogEntry = {
    id: "c1",
    kind: "custom",
    mode: "timer",
    typeId: bath.id,
    startedAt: new Date(2026, 8, 28, 14, 30).toISOString(),
    endedAt: null,
    note: "",
  };
  const { container, getStore, fromAnotherTab, unmount } = await renderSky({ eventTypes: [bath] });
  await click(container.querySelector("button.naptap-fab"));
  await click(byText(container.querySelector(".naptap-sheet") ?? container, "Banho"));
  await fromAnotherTab((state) => ({ ...state, entries: [timer] }), false);
  await click(container.querySelector('[data-action="start-custom-timer"]'));
  assert.deepEqual(getStore().entries, [timer]);
  assert.equal(container.querySelector(".naptap-dock-note")?.textContent, t("pt", "form.timerRunningNew"));
  await unmount();
});

test("the refusal stops naming Iniciar once another tab's sleep takes Iniciar away", async () => {
  const { container, fromAnotherTab, unmount } = await renderSky();
  await openForm(container, "sleep");
  await click(byText(container, "Guardar"));
  const alert = () => container.querySelector(".naptap-edit-problem")?.textContent;
  assert.equal(alert(), t("pt", "form.untouched"));
  await fromAnotherTab((state) => ({ ...state, entries: [runningSleep] }));
  assert.equal(alert(), t("pt", "form.untouchedPast"));
  await unmount();
});

test("a running timer's seconds are kept: the past one ends exactly where it began", async () => {
  const start = new Date(2026, 8, 28, 14, 23, 45).toISOString();
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: start,
    endedAt: null,
    runs: [{ side: "left", startedAt: start, endedAt: null }],
    note: "",
  };
  const { container, getStore, unmount } = await renderSky({ entries: [{ ...runningSleep, startedAt: start } as LogEntry, feed] });
  await openForm(container, "sleep");
  await setStamp(container, "sleep-start", "2026-09-28T13:10");
  assert.equal(container.querySelector(".naptap-edit-overlap[role=status]")?.textContent, "");
  await click(byText(container, "Guardar"));
  await waitForClose();
  await openForm(container, "breast");
  await openDrum(container, "breast-left");
  await pickOnWheel(container, "breast-left-minute", 6);
  await click(byText(container, "Guardar"));
  const [, , sleep, past] = getStore().entries;
  assert.equal(endedAt(sleep), start);
  assert.equal(endedAt(past), start);
  assert.ok(past?.kind === "breast");
  assert.equal(past.startedAt, new Date(2026, 8, 28, 14, 17, 45).toISOString());
  await unmount();
});

test("a second Guardar while the page slides out logs nothing more, on the page or on its question", async () => {
  for (const onQuestion of [false, true]) {
    const { container, getStore, unmount } = await renderSky();
    await openForm(container, "sleep");
    await type(container.querySelector("textarea"), "no carro");
    if (onQuestion) await click(byLabel(container, t("pt", "edit.back")));
    const guardar = container.querySelector(onQuestion ? '[data-action="discard-save"]' : ".naptap-edit-save");
    await click(guardar);
    await click(guardar);
    assert.equal(getStore().entries.length, 1, onQuestion ? "question" : "page");
    await unmount();
  }
});

test("Escape while a saved page slides out does not ask about unsaved changes", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "sleep");
  await type(container.querySelector("textarea"), "no carro");
  await click(container.querySelector(".naptap-edit-save"));
  assert.equal(getStore().entries.length, 1);
  assert.ok(container.querySelector('[data-testid="naptap-edit"]'));
  await act(async () => {
    dom.window.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape" }));
  });
  assert.ok(document.querySelector('[data-action="discard-confirm"]') === null);
  await unmount();
});

test("a side tapped on a feed another tab just started does not switch that feed", async () => {
  const feed: LogEntry = {
    id: "b1",
    kind: "breast",
    startedAt: new Date(2026, 8, 28, 14, 50).toISOString(),
    endedAt: null,
    runs: [{ side: "left", startedAt: new Date(2026, 8, 28, 14, 50).toISOString(), endedAt: null }],
    note: "",
  };
  const { container, getStore, fromAnotherTab, unmount } = await renderSky();
  await openForm(container, "breast");
  await fromAnotherTab((state) => ({ ...state, entries: [feed] }), false);
  await click(container.querySelector('[data-side="right"]'));
  assert.deepEqual(getStore().entries, [feed]);
  assert.equal(container.querySelector(".naptap-dock-note")?.textContent, t("pt", "form.feedRunningNew"));
  await unmount();
});

test("Iniciar clears what Guardar refused, even when the phone cannot write", async () => {
  const { container, unmount } = await renderSky({}, true);
  await openForm(container, "sleep");
  await click(byText(container, "Guardar"));
  assert.ok(container.querySelector(".naptap-edit-problem"));
  await click(container.querySelector('[data-action="start-sleep"]'));
  assert.ok(container.querySelector(".naptap-edit-problem") === null);
  await unmount();
});

test("an Iniciar the phone could not write leaves the new form open, even once another tab starts one", async () => {
  const { container, getStore, fromAnotherTab, unmount } = await renderSky({}, true);
  await openForm(container, "sleep");
  await click(container.querySelector('[data-action="start-sleep"]'));
  assert.equal(getStore().entries.length, 0);
  assert.ok(container.querySelector('[data-action="start-sleep"]'));
  await fromAnotherTab((state) => ({ ...state, entries: [runningSleep] }));
  assert.equal(container.querySelector(".naptap-dock-note")?.textContent, t("pt", "form.sleepRunningNew"));
  await unmount();
});

test("leaving a changed new form asks first, and Descartar adds nothing", async () => {
  const { container, getStore, unmount } = await renderSky();
  await click(byLabel(container, t("pt", "health.title")));
  await click(byLabel(container, t("pt", "edit.back")));
  await waitForClose();
  assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null);

  await click(byLabel(container, t("pt", "health.title")));
  await type(container.querySelector('[data-field="health-title"]'), "Febre");
  await click(byLabel(container, t("pt", "edit.back")));
  assert.ok(container.querySelector('[data-action="discard-confirm"]'));
  await click(byText(container, t("pt", "discard.discard")));
  await waitForClose();
  assert.equal(getStore().entries.length, 0);
  assert.ok(container.querySelector('[data-testid="naptap-edit"]') === null);
  await unmount();
});

test("a new form has no remove control, since nothing is stored yet", async () => {
  const { container, unmount } = await renderSky();
  await click(byLabel(container, t("pt", "health.title")));
  assert.ok(container.querySelector('[data-action="trash"]') === null);
  await unmount();
});

test("a failed write adds nothing and the form stays open with the save-failed notice", async () => {
  const { container, getStore, unmount } = await renderSky({}, true);
  await click(byLabel(container, t("pt", "health.title")));
  await type(container.querySelector('[data-field="health-title"]'), "Febre");
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assertSkyPage(container);
  assert.match(container.textContent ?? "", new RegExp(t("pt", "notice.saveFailed")));
  await unmount();
});

test("the new page is labelled in English when the log is English", async () => {
  const { container, unmount } = await renderSky({ locale: "en" });
  await openForm(container, "sleep");
  assertSkyPage(container);
  assert.match(container.textContent ?? "", /Sleep/);
  assert.ok(byText(container, "Start"));
  assert.ok(container.querySelector(`button[aria-label="${t("en", "edit.back")}"]`));
  await unmount();
});

test("the side picks and Iniciar dock at the bottom, with Voltar in the header", async () => {
  const { container, unmount } = await renderSky({ eventTypes: [bath] });
  await openForm(container, "breast");
  const dock = container.querySelector(".naptap-edit-dock");
  assert.ok(dock);
  assert.equal(dock.querySelectorAll(".naptap-edit-sides [data-side]").length, 2);
  assert.ok(dock.querySelector('button[aria-label="Voltar"]') === null);
  assert.ok(container.querySelector('.naptap-edit-top button[aria-label="Voltar"]'));
  assert.ok(container.querySelector(".naptap-edit-body .naptap-edit-sides") === null);
  await click(byLabel(container, "Voltar"));
  await waitForClose();

  await openForm(container, "sleep");
  assert.ok(container.querySelector('.naptap-edit-dock [data-action="start-sleep"]'));
  assert.ok(container.querySelector(".naptap-edit-body [data-action=\"start-sleep\"]") === null);
  await unmount();
});

test("a past sleep is typed into the new page and saved with Guardar", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "sleep");
  // Nothing typed yet: Guardar refuses and says why, so a stray tap logs nothing.
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Muda uma hora/);
  await setStamp(container, "sleep-start", "2026-09-28T12:10");
  await setStamp(container, "sleep-end", "2026-09-28T13:40");
  await type(container.querySelector("textarea"), "  no carro");
  await click(byText(container, "Guardar"));
  const [entry] = getStore().entries;
  assert.ok(entry?.kind === "sleep");
  assert.equal(entry.startedAt, new Date(2026, 8, 28, 12, 10).toISOString());
  assert.equal(entry.endedAt, new Date(2026, 8, 28, 13, 40).toISOString());
  assert.equal(entry.note, "no carro");
  // The kind shown pressed (Soneca, by the 12:10 start) is the kind stored.
  assert.equal(entry.sleepKind, "nap");
  await unmount();
});

test("a past sleep can be marked Sono noturno although it started by day", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "sleep");
  const pressed = () => container.querySelector('button[data-sleep-kind][aria-pressed="true"]')?.textContent;
  // The card opens on the hour before 15:00, so the start hour reads as a nap.
  assert.equal(pressed(), "Soneca");
  // Tapping the chip already pressed is no change: Guardar still refuses.
  await click(container.querySelector('button[data-sleep-kind="nap"]'));
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  await click(container.querySelector('button[data-sleep-kind="night"]'));
  assert.equal(pressed(), "Sono noturno");
  await click(byText(container, "Guardar"));
  const [entry] = getStore().entries;
  assert.ok(entry?.kind === "sleep");
  assert.equal(entry.sleepKind, "night");
  await unmount();
});

test("a past sleep that ends after now is refused with a message", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "sleep");
  await setStamp(container, "sleep-end", "2026-09-28T16:30");
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.match(container.textContent ?? "", new RegExp(t("pt", "form.timeFuture")));
  await unmount();
});

test("a past feed is typed as side lengths, ends now unless a start is picked, and saves", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "breast");
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Indica o tempo de pelo menos um lado/);
  await openDrum(container, "breast-left");
  await pickOnWheel(container, "breast-left-minute", 6);
  await openDrum(container, "breast-right");
  await pickOnWheel(container, "breast-right-minute", 4);
  assert.match(container.querySelector('[data-field="derived-end"]')?.textContent ?? "", /15:00/);
  await type(container.querySelector("textarea"), " sonolento ");
  await click(byText(container, "Guardar"));
  const [entry] = getStore().entries;
  assert.ok(entry?.kind === "breast");
  assert.equal(entry.note, "sonolento");
  assert.equal(entry.startedAt, new Date(nowMs - 10 * 60_000).toISOString());
  assert.equal(entry.endedAt, new Date(nowMs).toISOString());
  assert.deepEqual(
    entry.runs.map((run) => run.side).sort(),
    ["left", "right"],
  );
  await unmount();
});

test("a past feed that would end after now is refused with a message", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "breast");
  await openDrum(container, "breast-left");
  await pickOnWheel(container, "breast-left-minute", 30);
  await setStamp(container, "breast-start", "2026-09-28T14:50");
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 0);
  assert.match(container.textContent ?? "", new RegExp(t("pt", "form.breastEndFuture")));
  await unmount();
});

test("a typed feed with both sides asks which came first, and stores that order", async () => {
  const { container, getStore, unmount } = await renderSky();
  await openForm(container, "breast");
  assert.ok(container.querySelector("[data-first]") === null);
  await openDrum(container, "breast-left");
  await pickOnWheel(container, "breast-left-minute", 10);
  await openDrum(container, "breast-right");
  await pickOnWheel(container, "breast-right-minute", 5);
  // It starts on the suggested side (left, with no feed before), and the parent can change it.
  assert.equal(container.querySelector('[data-first="left"]')?.getAttribute("aria-pressed"), "true");
  await click(container.querySelector('[data-first="right"]'));
  await click(byText(container, "Guardar"));
  const [entry] = getStore().entries;
  assert.ok(entry?.kind === "breast");
  assert.deepEqual(
    entry.runs.map((run) => [run.side, run.endedAt !== null && Date.parse(run.endedAt) - Date.parse(run.startedAt)]),
    [
      ["right", 5 * 60_000],
      ["left", 10 * 60_000],
    ],
  );
  await unmount();
});

test("a new sleep left on its default times stores the hour before now, even in the hour the clocks repeat", async () => {
  // 160 minutes after midnight on 2026-10-25: in Europe/Lisbon the second 01:40, and an hour
  // before it the first 01:40, the same wall time. In a zone without DST it is an ordinary 02:40.
  // Either way the sleep spans the real hour.
  const midnight = new Date(2026, 9, 25, 0, 0, 0).getTime();
  currentNow = midnight + 160 * 60_000;
  try {
    const { container, getStore, unmount } = await renderSky();
    await openForm(container, "sleep");
    await type(container.querySelector("textarea"), "colo");
    await click(byText(container, "Guardar"));
    const [entry] = getStore().entries;
    assert.ok(entry?.kind === "sleep");
    assert.equal(entry.endedAt, new Date(currentNow).toISOString());
    assert.equal(entry.startedAt, new Date(currentNow - 60 * 60_000).toISOString());
    await unmount();
  } finally {
    currentNow = nowMs;
  }
});

test("a past sleep typed over another sleep warns and still saves as typed", async () => {
  const earlier: LogEntry = {
    id: "e1",
    kind: "sleep",
    startedAt: new Date(2026, 8, 28, 12, 0).toISOString(),
    endedAt: new Date(2026, 8, 28, 13, 0).toISOString(),
    note: "",
  };
  const { container, getStore, unmount } = await renderSky({ entries: [earlier] });
  await openForm(container, "sleep");
  await setStamp(container, "sleep-start", "2026-09-28T12:30");
  await setStamp(container, "sleep-end", "2026-09-28T13:30");
  assert.equal(
    container.querySelector(".naptap-edit-overlap")?.textContent,
    "Sobrepõe-se a outro sono (12:00 – 13:00).",
  );
  await click(byText(container, "Guardar"));
  assert.equal(getStore().entries.length, 2);
  await unmount();
});
