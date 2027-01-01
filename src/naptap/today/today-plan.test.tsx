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
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import assert from "node:assert/strict";
import { afterEach, test, vi } from "vitest";
import { act, useRef, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { PlannedNap } from "@/naptap/domain/day-plan.ts";
import type { LogState, SleepEntry, SleepKind } from "@/naptap/domain/types.ts";
import { AppShell } from "@/naptap/shell";
import { commitState } from "@/naptap/storage/commit.ts";
import { emptyState } from "@/naptap/storage/storage.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import { NapEditor } from "./nap-editor.tsx";

const at = (hour: number, minute = 0, day = 28) => new Date(2026, 8, day, hour, minute);
const noon = at(12).getTime();

const refuseTry = () => assert.fail("nothing tried");

const mounted: { root: Root; container: HTMLElement }[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  for (const { root, container } of mounted.splice(0)) {
    await act(async () => root.unmount());
    container.remove();
  }
});

async function render(node: ReactNode): Promise<{ root: Root; container: HTMLElement }> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted.push({ root, container });
  await act(async () => root.render(node));
  return { root, container };
}

/** The whole app over a log in memory, with its clock stopped. */
async function openApp(initial: LogState, now = noon) {
  const saved = { log: initial };
  function App() {
    const storeRef = useRef(initial);
    const [store, setStore] = useState(initial);
    const api: LogApi = {
      now,
      readNow: () => now,
      ready: true,
      recovered: false,
      saveError: false,
      store,
      commit(recipe) {
        const save = (next: LogState) => {
          storeRef.current = next;
          saved.log = next;
          setStore(next);
          return true;
        };
        return commitState(storeRef.current, recipe, save, new Date(now)).outcome;
      },
    };
    return (
      <LogTestProvider value={api}>
        <AppShell />
      </LogTestProvider>
    );
  }
  const { container } = await render(<App />);
  return { container, log: () => saved.log };
}

async function click(target: Element | null | undefined) {
  assert.ok(target);
  await act(async () => (target as HTMLElement).click());
}

function buttonNamed(root: ParentNode, text: string): HTMLElement {
  const found = [...root.querySelectorAll<HTMLElement>("button")].find((button) => button.textContent?.trim() === text);
  assert.ok(found, `no button named ${text}`);
  return found;
}

// Opens a chip's wheels, unless they are open already, and taps a number on one of them.
async function pick(chipId: string, wheel: "hour" | "minute", value: number) {
  const chip = document.getElementById(chipId);
  if (chip?.getAttribute("aria-expanded") !== "true") await click(chip);
  await click(document.querySelector(`#${chipId}-${wheel} [data-value="${value}"]`));
}

const sleep = (id: string, start: Date, end: Date | null, sleepKind: SleepKind): SleepEntry => ({
  id,
  kind: "sleep",
  startedAt: start.toISOString(),
  endedAt: end?.toISOString() ?? null,
  sleepKind,
  note: "",
});
const night = sleep("night", at(20, 0, 27), at(7), "night");
const nap = sleep("nap", at(9), at(10), "nap");

// Five months on 28 September 2026: wake windows of 2h and then 2h45, and naps of 1h.
const withLog = (...entries: SleepEntry[]): LogState => ({
  ...emptyState(),
  baby: { name: "Isaac", birthDate: "2026-04-28" },
  entries,
});
// Up at 7:00 with no nap yet: at noon the first one is due now, and two more after it.
const awake = withLog(night);

const nightHour = (screen: ParentNode) => screen.querySelector('[data-testid="plan-night"]')?.textContent;
const napBlocks = (screen: ParentNode) => [
  ...screen.querySelectorAll<HTMLElement>(".naptap-plan-sleep:not(.naptap-plan-night) button.naptap-plan-block"),
];
const nightBlock = (screen: ParentNode) => screen.querySelector(".naptap-plan-night .naptap-plan-block");

test("a nap already had opens its entry, and what is saved there moves the plan", async () => {
  const { container, log } = await openApp(withLog(night, nap));
  // 10:00, 2h45 awake, 1h, 2h45, 1h, 2h45.
  assert.equal(nightHour(container), "20:15");
  assert.match(napBlocks(container)[0]?.textContent ?? "", /1\.ª soneca.*editar o registo$/);
  await click(napBlocks(container)[0]);
  assert.ok(container.querySelector(".naptap-edit"), "the entry's page is open");
  await click(document.getElementById("sleep-end-time"));
  await click(document.querySelector('#sleep-end-minute [data-value="30"]'));
  await click(buttonNamed(container, "Guardar"));
  const saved = log().entries.find((entry) => entry.id === "nap");
  assert.equal(saved?.kind === "sleep" ? saved.endedAt : null, at(10, 30).toISOString());
  await vi.waitFor(() => assert.equal(nightHour(container), "20:45"));
  assert.doesNotMatch(container.textContent ?? "", /Simulação/);
});

test("the wake-up and a night begun open their entries; a night still due opens nothing", async () => {
  const startShown = async (state: LogState, now: number, find: (screen: ParentNode) => Element | null | undefined) => {
    const { container } = await openApp(state, now);
    await click(find(container));
    return container.querySelector("#sleep-start-time")?.textContent;
  };
  const wake = (screen: ParentNode) => screen.querySelector(".naptap-plan-wake-open");
  assert.equal(await startShown(awake, noon, wake), "20:00");
  const begun = sleep("tonight", at(19, 20), null, "night");
  assert.equal(await startShown(withLog(night, nap, begun), at(20).getTime(), nightBlock), "19:20");

  const { container } = await openApp(awake);
  assert.equal(nightBlock(container)?.tagName, "SPAN");
});

test("a longer nap moves the night, leaves the log alone, outlives the screen, and Repor undoes it", async () => {
  const start = withLog(night, nap);
  const { container, log } = await openApp(start);
  await click(napBlocks(container)[1]);
  assert.equal(napBlocks(container)[1]?.getAttribute("aria-expanded"), "true");
  await pick("plan-nap-2-length", "minute", 30);
  assert.equal(nightHour(container), "20:45");
  assert.match(container.textContent ?? "", /Simulação/);
  assert.equal(log(), start);

  await click(buttonNamed(container, "Rotina"));
  await click(buttonNamed(container, "Hoje"));
  assert.equal(nightHour(container), "20:45");
  // Opening a logged nap and going back keeps the trial too.
  await click(napBlocks(container)[0]);
  await click(container.querySelector('.naptap-edit button[aria-label="Voltar"]'));
  await vi.waitFor(() => assert.equal(nightHour(container), "20:45"));

  await click(buttonNamed(container, "Repor"));
  assert.equal(nightHour(container), "20:15");
  assert.doesNotMatch(container.textContent ?? "", /Simulação/);
});

test("a running nap is tried longer or shorter with the log left alone, and a link opens its entry", async () => {
  const start = withLog(night, nap, sleep("open", at(11, 30), null, "nap"));
  const { container, log } = await openApp(start);
  assert.equal(nightHour(container), "19:00");
  await click(napBlocks(container)[1]);
  assert.ok(document.getElementById("plan-nap-2-start") === null, "its start is in the log");
  await pick("plan-nap-2-length", "minute", 30);
  assert.equal(nightHour(container), "19:30");
  assert.match(container.textContent ?? "", /Simulação/);

  await pick("plan-nap-2-length", "hour", 0);
  assert.equal(nightHour(container), "18:30");
  // 15 minutes from 11:30 is before noon, and the baby is still asleep.
  await pick("plan-nap-2-length", "minute", 15);
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /ainda não acabou/);
  assert.equal(nightHour(container), "18:30");
  await click(buttonNamed(container, "Repor"));
  assert.equal(nightHour(container), "19:00");
  assert.equal(log(), start);

  await click(napBlocks(container)[1]);
  await click(buttonNamed(container, "Editar o registo"));
  assert.equal(container.querySelector("#sleep-start-time")?.textContent, "11:30");
});

test("the sleep running, nap or night, is stopped from its card, and a double tap opens nothing", async () => {
  const tonight = sleep("open", at(19, 20), null, "night");
  const cases = [
    { state: withLog(night, nap, sleep("open", at(11, 30), null, "nap")), now: noon, row: (screen: ParentNode) => napBlocks(screen)[1] },
    { state: withLog(night, nap, tonight), now: at(20).getTime(), row: nightBlock },
  ];
  for (const { state, now, row } of cases) {
    const { container, log } = await openApp(state, now);
    const stops = container.querySelectorAll('.naptap-plan [data-action="stop-timer"]');
    assert.equal(stops.length, 1);
    assert.equal(stops[0]?.getAttribute("aria-label"), "Acordou");
    assert.ok(stops[0]?.parentElement?.contains(row(container) ?? null), "the stop is beside the running sleep");
    assert.ok(row(container)?.querySelector("svg") === null, "the stop has the pencil's place");

    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    await click(stops[0]);
    const stopped = log().entries.find((entry) => entry.id === "open");
    assert.equal(stopped?.kind === "sleep" ? stopped.endedAt : null, new Date(now).toISOString());
    assert.ok(container.querySelector('.naptap-plan [data-action="stop-timer"]') === null);

    clock.mockReturnValue(now + 120);
    await click(row(container));
    assert.ok(container.querySelector(".naptap-edit") === null, "the second tap of a double tap");
    clock.mockReturnValue(now + 900);
    await click(row(container));
    assert.ok(container.querySelector(".naptap-edit"));
    clock.mockRestore();
  }
});

test("a stop right after a tap on the running nap still stops it", async () => {
  const { container, log } = await openApp(withLog(night, nap, sleep("open", at(11, 30), null, "nap")));
  const clock = vi.spyOn(Date, "now").mockReturnValue(noon);
  await click(napBlocks(container)[1]);
  clock.mockReturnValue(noon + 200);
  await click(container.querySelector('.naptap-plan [data-action="stop-timer"]'));
  const stopped = log().entries.find((entry) => entry.id === "open");
  assert.equal(stopped?.kind === "sleep" ? stopped.endedAt : null, new Date(noon).toISOString());
});

test("awake in a night already begun, the card has no stop; asleep again, its stop ends that stretch", async () => {
  const first = sleep("first", at(19, 20), at(20), "night");
  const awakeAgain = await openApp(withLog(night, nap, first), at(20, 10).getTime());
  assert.ok(awakeAgain.container.querySelector(".naptap-plan-running") === null);
  assert.ok(nightBlock(awakeAgain.container)?.querySelector("svg"), "its pencil is back");

  const second = sleep("second", at(20, 30), null, "night");
  const { container, log } = await openApp(withLog(night, nap, first, second), at(21).getTime());
  await click(container.querySelector('.naptap-plan [data-action="stop-timer"]'));
  const ends = log().entries.map((entry) => (entry.kind === "sleep" ? entry.endedAt : null));
  assert.deepEqual(ends.slice(-2), [at(20).toISOString(), at(21).toISOString()]);
});

test("a nap that begins with its wheels open drops what they had refused, and keeps its length to try", async () => {
  const { container } = await openApp(awake);
  await click(napBlocks(container)[0]);
  await pick("plan-nap-1-length", "hour", 0);
  await pick("plan-nap-1-start", "hour", 6);
  assert.ok(container.querySelector('[role="alert"]'));
  await click(container.querySelector('[data-testid="sky-orb-sleep"]'));
  await click(buttonNamed(container, "Dormir agora"));
  await vi.waitFor(() => assert.ok(container.querySelector('.naptap-plan-sleep[data-state="running"]')));
  assert.ok(container.querySelector('[role="alert"]') === null);
  assert.ok(document.getElementById("plan-nap-1-start") === null);
  assert.equal(document.getElementById("plan-nap-1-length")?.getAttribute("aria-expanded"), "true");
});

test("the rest of Hoje reads the log, not the day being tried", async () => {
  const { container } = await openApp(awake);
  const rest = () => [".naptap-current", ".naptap-list"].map((part) => container.querySelector(part)?.innerHTML);
  const before = rest();
  assert.match(before[0] ?? "", /A janela de sono terminou às 09:00/);
  await click(napBlocks(container)[0]);
  await pick("plan-nap-1-start", "hour", 13);
  assert.match(container.textContent ?? "", /Simulação/);
  assert.deepEqual(rest(), before);
});

test("a start the nap cannot take says why and leaves the plan, and a good one clears it", async () => {
  const { container } = await openApp(awake);
  assert.equal(nightHour(container), "23:15");
  await click(napBlocks(container)[0]);
  await pick("plan-nap-1-start", "hour", 6);
  assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /depois das 07:00/);
  assert.equal(nightHour(container), "23:15");
  await pick("plan-nap-1-start", "hour", 13);
  assert.ok(container.querySelector('[role="alert"]') === null);
  assert.equal(nightHour(container), "20:30");
});

test("Repor also drops what the wheels held and the plan had refused", async () => {
  const { container } = await openApp(awake);
  await click(napBlocks(container)[0]);
  await pick("plan-nap-1-length", "hour", 2);
  await pick("plan-nap-1-start", "hour", 6);
  assert.ok(container.querySelector('[role="alert"]'));
  await click(buttonNamed(container, "Repor"));
  assert.ok(container.querySelector('[role="alert"]') === null);
  await click(napBlocks(container)[0]);
  await pick("plan-nap-1-start", "hour", 13);
  assert.equal(document.getElementById("plan-nap-1-length")?.textContent, "1h");
  assert.equal(nightHour(container), "20:30");
});

test("a nap still running at the minute it is due to end keeps the one Agora", async () => {
  const { container } = await openApp(withLog(night, sleep("open", at(10, 30), null, "nap")));
  assert.equal(
    container.querySelector('.naptap-plan-sleep[data-state="running"] .naptap-plan-until')?.textContent,
    "até às 12:00 · 1h30",
  );
  assert.equal(container.querySelectorAll(".naptap-plan-now").length, 1);
});

test("a nap that opens its wheels is brought to the top, and not again as they turn", async () => {
  const { container } = await openApp(withLog(night, nap));
  const row = napBlocks(container)[1]?.closest("li");
  assert.ok(row);
  const scrolled = vi.fn();
  row.scrollIntoView = scrolled;
  await click(napBlocks(container)[1]);
  assert.equal(scrolled.mock.calls.length, 1);
  await pick("plan-nap-2-length", "minute", 30);
  assert.equal(scrolled.mock.calls.length, 1);
});

const due = (start: Date, woke: Date, minutes: number): PlannedNap => ({
  state: "planned",
  entryId: null,
  startMs: start.getTime(),
  sleepMs: minutes * 60_000,
  endMs: start.getTime() + minutes * 60_000,
  awakeBeforeMs: start.getTime() - woke.getTime(),
  tried: false,
});

test("a nap the plan itself put past midnight opens with no complaint", async () => {
  const late = at(23, 10);
  const { container } = await render(
    <NapEditor id="late" nap={due(late, at(21, 55), 75)} now={late.getTime()} locale="pt" onTry={refuseTry} />,
  );
  assert.ok(container.querySelector('[role="alert"]') === null);
  await pick("late-start", "minute", 30);
  assert.ok(container.querySelector('[role="alert"]'));
});

test("a start refused once is forgotten when the plan moves to allow it", async () => {
  const wheels = (start: Date, woke: Date, now: Date) => (
    <NapEditor id="moved" nap={due(start, woke, 75)} now={now.getTime()} locale="pt" onTry={refuseTry} />
  );
  const { root, container } = await render(wheels(at(13, 20), at(10, 10), at(9)));
  await pick("moved-start", "hour", 9);
  assert.ok(container.querySelector('[role="alert"]'));
  // The nap before it ended early, so 09:20 would fit; then the clock passes it.
  await act(async () => root.render(wheels(at(12, 20), at(9, 10), at(9, 10))));
  await act(async () => root.render(wheels(at(12, 20), at(9, 10), at(9, 25))));
  assert.ok(container.querySelector('[role="alert"]') === null);
  assert.equal(document.getElementById("moved-start")?.textContent, "12:20");
});
