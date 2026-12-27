import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  HTMLInputElement: dom.window.HTMLInputElement,
  Node: dom.window.Node,
  Element: dom.window.Element,
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NapEditor } from "./nap-editor.tsx";
import { AppShell } from "@/naptap/shell";
import { t } from "@/naptap/i18n.ts";
import { QUESTION_TAP_WINDOW_MS } from "@/naptap/ui/discard-question.tsx";
import { emptyState } from "@/naptap/storage/storage.ts";
import { commitState } from "@/naptap/storage/commit.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import type { LogState } from "@/naptap/domain/types.ts";

const nowMs = new Date(2026, 8, 28, 12, 0, 0).getTime();

function Harness({
  initial,
  failWrites = false,
  onStore,
  children,
}: {
  initial: LogState;
  failWrites?: boolean;
  onStore: (read: () => LogState, writeElsewhere: (state: LogState) => void) => void;
  children: React.ReactNode;
}) {
  const storeRef = useRef(initial);
  const [store, setStore] = useState(initial);
  useEffect(() => {
    // writeElsewhere: another tab saved, and this tab has not followed it yet. The next commit
    // starts from it, while the screen still shows the old log.
    onStore(
      () => storeRef.current,
      (state) => {
        storeRef.current = state;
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
      const save = (next: LogState) => {
        if (failWrites) return false;
        storeRef.current = next;
        setStore(next);
        return true;
      };
      return commitState(storeRef.current, recipe, save, new Date(nowMs)).outcome;
    },
  };
  return <LogTestProvider value={api}>{children}</LogTestProvider>;
}

// Every mounted root is torn down in afterEach, even when an assertion threw: a Base UI modal
// left open by a failed test would otherwise fight the next test's modal for focus, forever.
const mounted: { root: Root; container: HTMLElement }[] = [];

// A clock that stands still unless moved, so a double tap is two taps at one instant and
// passTapWindow moves past the question's tap window, however slow the machine is.
let clockOffset = 0;
let clockPinned = false;
const realNow = Date.now.bind(Date);
function pinClock() {
  if (clockPinned) return;
  clockPinned = true;
  const base = realNow();
  vi.spyOn(Date, "now").mockImplementation(() => base + clockOffset);
}
function passTapWindow() {
  pinClock();
  clockOffset += QUESTION_TAP_WINDOW_MS;
}

afterEach(async () => {
  vi.restoreAllMocks();
  clockOffset = 0;
  clockPinned = false;
  for (const { root, container } of mounted.splice(0)) {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  }
  document.body.replaceChildren();
});

async function mount(
  initial: LogState,
  options: { failWrites?: boolean } = {},
) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  mounted.push({ root, container });
  let getStore: () => LogState = () => initial;
  let writeElsewhere: (state: LogState) => void = () => undefined;
  await act(async () => {
    root.render(
      <Harness
        initial={initial}
        failWrites={options.failWrites}
        onStore={(read, write) => {
          getStore = read;
          writeElsewhere = write;
        }}
      >
        <AppShell />
      </Harness>,
    );
  });
  return {
    container,
    root,
    getStore: () => getStore(),
    writeElsewhere: (state: LogState) => writeElsewhere(state),
  };
}

async function click(target: Element | null) {
  assert.ok(target);
  await act(async () => {
    (target as HTMLElement).click();
  });
}

async function openRoutine(container: HTMLElement): Promise<HTMLElement> {
  const tab = [...container.querySelectorAll<HTMLElement>("nav button")].find(
    (button) => button.textContent?.trim() === "Rotina" || button.textContent?.trim() === "Routine",
  );
  await click(tab ?? null);
  const screen = container.querySelector<HTMLElement>('[data-testid="routine"]');
  assert.ok(screen);
  return screen;
}

function buttonNamed(root: ParentNode, text: string): HTMLElement {
  const found = [...root.querySelectorAll<HTMLElement>("button")].find(
    (button) => button.textContent?.trim() === text,
  );
  assert.ok(found, `no button named ${text}`);
  return found;
}

function dialog(): HTMLElement {
  const found = document.querySelector<HTMLElement>('[role="dialog"]');
  assert.ok(found);
  return found;
}

// Opens a chip's wheels, unless they are open already, and taps a number on one of them.
async function pick(chipId: string, wheel: "hour" | "minute" | "count", value: number) {
  const chip = document.getElementById(chipId);
  if (chip?.getAttribute("aria-expanded") !== "true") await click(chip);
  await click(document.querySelector(`#${chipId}-${wheel} [data-value="${value}"]`));
}

// Five months on 28 September 2026: the 5–6 months row, wake windows 2h and then 2h45.
const isaac: LogState = {
  ...emptyState(),
  baby: { name: "Isaac", birthDate: "2026-04-28" },
};

test("Rotina shows the figures for the baby's age and every age of the reference", async () => {
  const { container } = await mount(isaac);
  const screen = await openRoutine(container);
  assert.equal(screen.querySelector("h1")?.textContent, "Rotina de sono");
  assert.equal(screen.querySelector("#routine-now")?.textContent, "Agora · 5–6 meses");
  const figures = screen.querySelector(".naptap-routine-figures");
  assert.match(figures?.textContent ?? "", /^Janela de sono \(tempo acordado\)Primeira janela2hOutras janelas2h45Sonecas/);
  assert.match(figures?.textContent ?? "", /Sonecas2 – 3/);
  assert.match(figures?.textContent ?? "", /Jejum noturno9h/);
  assert.match(screen.querySelector('.naptap-routine-age[aria-current="true"]')?.textContent ?? "", /Primeira janela 2h · outras 2h45/);
  const ages = [...screen.querySelectorAll<HTMLElement>(".naptap-routine-age")];
  assert.equal(ages.length, 14);
  const current = ages.filter((age) => age.getAttribute("aria-current") === "true");
  assert.equal(current.length, 1);
  assert.match(current[0]?.textContent ?? "", /5–6 meses/);
  assert.equal(screen.querySelectorAll(".naptap-routine-notes li").length, 7);
});

test("Rotina says, before any figure, that the figures are a guide and not a rule", async () => {
  const { container } = await mount(isaac);
  const screen = await openRoutine(container);
  const note = screen.querySelector('[role="note"]');
  assert.match(note?.textContent ?? "", /orientação, não uma regra.*normal dormir um pouco mais ou menos/);
  const figures = screen.querySelector(".naptap-routine-figures");
  assert.ok(note && figures);
  assert.ok(note.compareDocumentPosition(figures) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
});

test("without a birth date Rotina asks for one and opens the baby's sheet", async () => {
  const { container } = await mount(emptyState());
  const screen = await openRoutine(container);
  assert.ok(screen.querySelector("#routine-now") === null);
  assert.match(screen.textContent ?? "", /Defina a data de nascimento/);
  await click(buttonNamed(screen, "Definir nascimento"));
  assert.equal(dialog().querySelector("h2")?.textContent, "Bebé");
});

test("adjusting the wake windows keeps them, marks the age and moves Hoje's next sleep", async () => {
  const { container, getStore } = await mount({
    ...isaac,
    entries: [
      {
        id: "s1",
        kind: "sleep",
        startedAt: new Date(2026, 8, 28, 8, 0).toISOString(),
        endedAt: new Date(2026, 8, 28, 10, 0).toISOString(),
        note: "",
      },
    ],
  });
  const screen = await openRoutine(container);
  await click(buttonNamed(screen, "Ajustar"));
  assert.equal(dialog().querySelector("h2")?.textContent, "5–6 meses");
  assert.match(dialog().textContent ?? "", /Primeira janelaReferência: 2h2h.*Outras janelasReferência: 2h452h45/);
  // 2h → 1h45, and 2h45 → 2h30.
  await pick("routine-wakeWindow-min", "hour", 1);
  await pick("routine-wakeWindow-min", "minute", 45);
  await pick("routine-wakeWindow-max", "minute", 30);
  await click(buttonNamed(dialog(), "Guardar"));

  assert.ok(document.querySelector('[role="dialog"]') === null);
  assert.deepEqual(getStore().routine, [{ fromMonth: 5, wakeWindow: { min: 105, max: 150 } }]);
  const figures = screen.querySelector(".naptap-routine-figures");
  assert.match(figures?.textContent ?? "", /Primeira janelaAjustado1h45Outras janelasAjustado2h30/);
  const current = screen.querySelector('.naptap-routine-age[aria-current="true"]');
  assert.match(current?.textContent ?? "", /Ajustado/);

  await click(buttonNamed(container, "Hoje"));
  assert.equal(
    container.querySelector('[data-testid="next-sleep"]')?.textContent,
    "Próximo sono por volta das 12:30",
  );
});

test("a minimum above the maximum is refused, and nothing is kept", async () => {
  const { container, getStore } = await mount(isaac);
  const screen = await openRoutine(container);
  await click(buttonNamed(screen, "Ajustar"));
  await pick("routine-nightSleep-min", "hour", 13);
  await click(buttonNamed(dialog(), "Guardar"));
  assert.equal(
    dialog().querySelector('[role="alert"]')?.textContent,
    "Sono noturno: o mínimo não pode passar do máximo.",
  );
  assert.deepEqual(getStore().routine, []);
  // The next attempt starts clean: putting it right clears the notice and saves.
  // 13h30 back to 11h30: the minutes wheel kept the reference's 30.
  await pick("routine-nightSleep-min", "hour", 11);
  await click(buttonNamed(dialog(), "Guardar"));
  assert.ok(document.querySelector('[role="dialog"]') === null);
  assert.deepEqual(getStore().routine, [{ fromMonth: 5, nightSleep: { min: 690, max: 720 } }]);
});

test("a first window longer than the others, or of nothing, is refused in their own words", async () => {
  const { container, getStore } = await mount(isaac);
  await click(buttonNamed(await openRoutine(container), "Ajustar"));
  await pick("routine-wakeWindow-min", "hour", 3);
  await click(buttonNamed(dialog(), "Guardar"));
  const alert = () => dialog().querySelector('[role="alert"]')?.textContent;
  assert.equal(alert(), "A primeira janela não pode ser maior do que as outras.");
  await pick("routine-wakeWindow-min", "hour", 0);
  await click(buttonNamed(dialog(), "Guardar"));
  assert.equal(alert(), "As janelas de sono têm de ser maiores que zero.");
  assert.deepEqual(getStore().routine, []);
  // The first window alone: the others stay the reference's, unmarked.
  await pick("routine-wakeWindow-min", "hour", 1);
  await click(buttonNamed(dialog(), "Guardar"));
  assert.deepEqual(getStore().routine, [{ fromMonth: 5, wakeWindow: { min: 60, max: 165 } }]);
  assert.match(
    container.querySelector(".naptap-routine-figures")?.textContent ?? "",
    /Primeira janelaAjustado1hOutras janelas2h45/,
  );
});

test("any age can be adjusted from the list, and reset to the reference", async () => {
  const { container, getStore } = await mount({
    ...isaac,
    routine: [{ fromMonth: 2, wakeWindow: { min: 90, max: 135 } }],
  });
  const screen = await openRoutine(container);
  const row = [...screen.querySelectorAll<HTMLElement>(".naptap-routine-age")].find((age) =>
    /^2–3 meses/.test(age.textContent ?? ""),
  );
  assert.match(row?.textContent ?? "", /Primeira janela 1h30 · outras 2h15.*Ajustado/);
  await click(row ?? null);
  assert.equal(dialog().querySelector("h2")?.textContent, "2–3 meses");
  await click(buttonNamed(dialog(), "Repor referência"));
  assert.deepEqual(getStore().routine, [{ fromMonth: 2, wakeWindow: { min: 90, max: 135 } }]);
  await click(buttonNamed(dialog(), "Guardar"));
  assert.deepEqual(getStore().routine, []);
});

test("a failed save keeps the sheet open, says so in it, and keeps the routine as it was", async () => {
  const { container, getStore } = await mount(isaac, { failWrites: true });
  const screen = await openRoutine(container);
  await click(buttonNamed(screen, "Ajustar"));
  await pick("routine-wakeWindow-max", "hour", 3);
  await click(buttonNamed(dialog(), "Guardar"));
  assert.ok(document.querySelector('[role="dialog"]'));
  assert.equal(dialog().querySelector('[role="alert"]')?.textContent, t("pt", "notice.saveFailed"));
  assert.deepEqual(getStore().routine, []);
});

test("Rotina speaks English", async () => {
  const { container } = await mount({ ...isaac, locale: "en" });
  const screen = await openRoutine(container);
  assert.equal(screen.querySelector("h1")?.textContent, "Sleep routine");
  assert.equal(screen.querySelector("#routine-now")?.textContent, "Now · 5–6 months");
  assert.match(screen.textContent ?? "", /Wake window \(time awake\)First window2hOther windows2h45/);
  assert.match(
    screen.querySelector('[role="note"]')?.textContent ?? "",
    /a guide, not a rule.*sleeping a little more or less.*is normal/,
  );
  await click(buttonNamed(screen, "Adjust"));
  assert.match(dialog().textContent ?? "", /Reference: 2h45/);
  assert.ok(buttonNamed(dialog(), "Reset to reference"));
});

test("another tab that saved the same figures first leaves nothing to do: the sheet closes", async () => {
  const { container, getStore, writeElsewhere } = await mount(isaac);
  const screen = await openRoutine(container);
  await click(buttonNamed(screen, "Ajustar"));
  await pick("routine-wakeWindow-min", "hour", 1);
  await pick("routine-wakeWindow-min", "minute", 45);
  const same = [{ fromMonth: 5, wakeWindow: { min: 105, max: 165 } }];
  writeElsewhere({ ...isaac, routine: same });
  await click(buttonNamed(dialog(), "Guardar"));
  assert.ok(document.querySelector('[role="dialog"]') === null);
  assert.deepEqual(getStore().routine, same);
});

test("another tab's change to a field this sheet did not touch survives the save", async () => {
  const { container, getStore, writeElsewhere } = await mount(isaac);
  const screen = await openRoutine(container);
  await click(buttonNamed(screen, "Ajustar"));
  await pick("routine-wakeWindow-min", "hour", 1);
  await pick("routine-wakeWindow-min", "minute", 45);
  writeElsewhere({ ...isaac, routine: [{ fromMonth: 5, nightSleep: { min: 600, max: 660 } }] });
  await click(buttonNamed(dialog(), "Guardar"));
  assert.deepEqual(getStore().routine, [
    { fromMonth: 5, wakeWindow: { min: 105, max: 165 }, nightSleep: { min: 600, max: 660 } },
  ]);
});

async function pressEscape() {
  await act(async () => {
    document.dispatchEvent(
      new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event,
    );
  });
}

function question(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-action="discard-confirm"]');
}

test("closing the age sheet with a moved figure asks first, and going back keeps it", async () => {
  const { container, getStore } = await mount(isaac);
  const screen = await openRoutine(container);
  await click(buttonNamed(screen, "Ajustar"));
  await pick("routine-wakeWindow-max", "hour", 3);
  await click(document.querySelector('button[aria-label="Fechar"]'));
  assert.ok(document.querySelector('[role="dialog"]'), "the sheet stays");
  assert.match(question()?.textContent ?? "", /Alterações por guardar/);
  // Escape (or a tap outside) answers "back to the form", once past the tap window.
  passTapWindow();
  await pressEscape();
  assert.ok(question() === null);
  assert.equal(document.getElementById("routine-wakeWindow-max")?.textContent, "3h45");
  assert.deepEqual(getStore().routine, []);
});

test("Descartar drops the moved figures; Guardar from the question saves them", async () => {
  const discard = await mount(isaac);
  await click(buttonNamed(await openRoutine(discard.container), "Ajustar"));
  await pick("routine-wakeWindow-max", "hour", 3);
  await pressEscape();
  await click(document.querySelector('[data-action="discard-leave"]'));
  assert.ok(document.querySelector('[role="dialog"]') === null);
  assert.deepEqual(discard.getStore().routine, []);

  const keep = await mount(isaac);
  await click(buttonNamed(await openRoutine(keep.container), "Ajustar"));
  await pick("routine-wakeWindow-max", "hour", 3);
  await pressEscape();
  await click(document.querySelector('[data-action="discard-save"]'));
  assert.ok(document.querySelector('[role="dialog"]') === null);
  assert.deepEqual(keep.getStore().routine, [{ fromMonth: 5, wakeWindow: { min: 120, max: 225 } }]);
});

test("Guardar from the question with a refused figure goes back to the form and says why", async () => {
  const { container, getStore } = await mount(isaac);
  await click(buttonNamed(await openRoutine(container), "Ajustar"));
  await pick("routine-nightSleep-min", "hour", 13);
  document.getElementById("routine-nightSleep-min")?.focus();
  await pressEscape();
  await click(document.querySelector('[data-action="discard-save"]'));
  assert.ok(question() === null);
  // The form stays, so focus goes back where it was before the question.
  assert.equal(document.activeElement?.id, "routine-nightSleep-min");
  assert.equal(
    dialog().querySelector('[role="alert"]')?.textContent,
    "Sono noturno: o mínimo não pode passar do máximo.",
  );
  assert.deepEqual(getStore().routine, []);
});

test("closing with no figure changed, or one moved and back, does not ask", async () => {
  const { container } = await mount(isaac);
  await click(buttonNamed(await openRoutine(container), "Ajustar"));
  await pick("routine-wakeWindow-max", "hour", 3);
  await pick("routine-wakeWindow-max", "hour", 2);
  await pressEscape();
  assert.ok(question() === null);
  assert.ok(document.querySelector('[role="dialog"]') === null);
});

// Up at 7:00 on a day with no nap yet: at noon the first one is due now, and two more after it.
const awake: LogState = {
  ...isaac,
  entries: [
    {
      id: "night",
      kind: "sleep",
      startedAt: new Date(2026, 8, 27, 20, 0).toISOString(),
      endedAt: new Date(2026, 8, 28, 7, 0).toISOString(),
      note: "",
    },
  ],
};
const nightHour = (screen: ParentNode) => screen.querySelector('[data-testid="plan-night"]')?.textContent;
const napBlock = (screen: ParentNode, index: number) =>
  screen.querySelectorAll<HTMLElement>("button.naptap-plan-block")[index] ?? null;

test("Rotina plans today between the guide note and the figures", async () => {
  const { container } = await mount(awake);
  const screen = await openRoutine(container);
  const plan = screen.querySelector(".naptap-plan");
  const note = screen.querySelector('[role="note"]');
  const figures = screen.querySelector(".naptap-routine-figures");
  assert.ok(plan && note && figures);
  assert.ok(note.compareDocumentPosition(plan) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.ok(plan.compareDocumentPosition(figures) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.match(plan.textContent ?? "", /07:00.*Despertar.*1\.ª soneca.*2\.ª soneca.*3\.ª soneca.*Sono noturno/);
  assert.equal(nightHour(screen), "23:15");
  assert.equal(screen.querySelector(".naptap-plan-night .naptap-plan-until")?.textContent, "até às 07:00");
});

test("without a night logged Rotina says what the plan needs", async () => {
  const { container } = await mount(isaac);
  const screen = await openRoutine(container);
  assert.ok(screen.querySelector(".naptap-plan") === null);
  assert.match(screen.textContent ?? "", /Registe o sono da noite para o ver/);
});

test("a longer nap moves the night, leaves the log alone, outlives the tab, and Repor undoes it", async () => {
  const { container, getStore } = await mount(awake);
  let screen = await openRoutine(container);
  await click(napBlock(screen, 0));
  assert.equal(napBlock(screen, 0)?.getAttribute("aria-expanded"), "true");
  await pick("plan-nap-1-length", "hour", 2);
  assert.equal(nightHour(screen), "20:30");
  assert.match(screen.textContent ?? "", /Simulação/);
  assert.deepEqual(getStore(), awake);

  // Hoje shows the day as the log has it, not the one being tried.
  await click(buttonNamed(container, "Hoje"));
  assert.equal(nightHour(container), "23:15");
  assert.doesNotMatch(container.textContent ?? "", /Simulação/);
  screen = await openRoutine(container);
  assert.equal(nightHour(screen), "20:30");

  await click(buttonNamed(screen, "Repor"));
  assert.equal(nightHour(screen), "23:15");
  assert.doesNotMatch(screen.textContent ?? "", /Simulação/);
});

test("a start the nap cannot take says why and leaves the plan, and a good one clears it", async () => {
  const { container } = await mount(awake);
  const screen = await openRoutine(container);
  await click(napBlock(screen, 0));
  await pick("plan-nap-1-start", "hour", 6);
  assert.match(screen.querySelector('[role="alert"]')?.textContent ?? "", /depois das 07:00/);
  assert.equal(nightHour(screen), "23:15");
  await pick("plan-nap-1-start", "hour", 13);
  assert.ok(screen.querySelector('[role="alert"]') === null);
  assert.equal(nightHour(screen), "20:30");
});

test("Repor also drops what the wheels held and the plan had refused", async () => {
  const { container } = await mount(awake);
  const screen = await openRoutine(container);
  await click(napBlock(screen, 0));
  await pick("plan-nap-1-length", "hour", 2);
  await pick("plan-nap-1-start", "hour", 6);
  assert.ok(screen.querySelector('[role="alert"]'));
  await click(buttonNamed(screen, "Repor"));
  assert.ok(screen.querySelector('[role="alert"]') === null);
  await click(napBlock(screen, 0));
  await pick("plan-nap-1-start", "hour", 13);
  assert.equal(document.getElementById("plan-nap-1-length")?.textContent, "1h");
  assert.equal(nightHour(screen), "20:30");
});

test("a nap still running at the minute it is due to end keeps the one Agora", async () => {
  const running = { id: "nap", kind: "sleep" as const, endedAt: null, note: "" };
  const startedAt = new Date(2026, 8, 28, 10, 30).toISOString();
  const { container } = await mount({ ...awake, entries: [...awake.entries, { ...running, startedAt }] });
  const screen = await openRoutine(container);
  assert.equal(screen.querySelector('.naptap-plan-sleep[data-state="running"] .naptap-plan-until')?.textContent, "até às 12:00");
  assert.equal(screen.querySelectorAll(".naptap-plan-now").length, 1);
});

test("a nap the plan itself put past midnight opens with no complaint", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const startMs = new Date(2026, 8, 28, 23, 10).getTime();
  const sleepMs = 75 * 60_000;
  const nap = { state: "planned" as const, startMs, sleepMs, endMs: startMs + sleepMs, awakeBeforeMs: sleepMs, tried: false };
  await act(async () => {
    root.render(<NapEditor id="late" nap={nap} now={startMs} locale="pt" onTry={() => assert.fail("nothing tried")} />);
  });
  assert.ok(container.querySelector('[role="alert"]') === null);
  await pick("late-start", "minute", 30);
  assert.ok(container.querySelector('[role="alert"]'));
});

test("a start refused once is forgotten when the plan moves to allow it", async () => {
  const at = (hour: number, minute: number) => new Date(2026, 8, 28, hour, minute).getTime();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  const show = (start: number, woke: number, now: number) =>
    act(async () => {
      const nap = {
        state: "planned" as const,
        startMs: start,
        sleepMs: 75 * 60_000,
        endMs: start + 75 * 60_000,
        awakeBeforeMs: start - woke,
        tried: false,
      };
      root.render(<NapEditor id="moved" nap={nap} now={now} locale="pt" onTry={() => assert.fail("nothing tried")} />);
    });
  await show(at(13, 20), at(10, 10), at(9, 0));
  await pick("moved-start", "hour", 9);
  assert.ok(container.querySelector('[role="alert"]'));
  // The nap before it ended early, so 09:20 would fit; then the clock passes it.
  await show(at(12, 20), at(9, 10), at(9, 10));
  await show(at(12, 20), at(9, 10), at(9, 25));
  assert.ok(container.querySelector('[role="alert"]') === null);
  assert.equal(document.getElementById("moved-start")?.textContent, "12:20");
});
