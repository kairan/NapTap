import assert from "node:assert/strict";
import { test } from "vitest";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountScreen } from "@/daybook/account-screen";
import { BabyDialogForm } from "@/daybook/baby-dialog";
import { BreastScreen } from "@/daybook/breast-screen";
import { DayStrip } from "@/daybook/day-strip";
import { HomeScreen } from "@/daybook/home-screen";
import { InstantScreen } from "@/daybook/instant-screen";
import {
  openSleep,
  pauseBreast,
  startSide,
  startSleep,
  stopSleep,
} from "@/daybook/log.ts";
import { sampleState } from "@/daybook/sample.ts";
import { emptyState } from "@/daybook/storage.ts";
import { DaybookShell } from "@/daybook/shell";
import { SleepScreen } from "@/daybook/sleep-screen";
import {
  DaybookTestProvider,
  type DaybookApi,
} from "@/daybook/store.tsx";
import { TimelineScreen } from "@/daybook/timeline-screen";
import { timelineDays } from "@/daybook/view.ts";

const monday = new Date(2026, 8, 28, 12, 0, 0);
const mondayMs = monday.getTime();

function fakeApi(overrides: Partial<DaybookApi> = {}): DaybookApi {
  return {
    now: mondayMs,
    ready: true,
    recovered: false,
    saveError: false,
    showLegacyHint: false,
    store: emptyState(),
    commit: () => true,
    dismissLegacyHint: () => undefined,
    ...overrides,
  };
}

function renderWithApi(ui: ReactNode, api: DaybookApi): string {
  return renderToStaticMarkup(
    <DaybookTestProvider value={api}>{ui}</DaybookTestProvider>,
  );
}

const homeHandlers = {
  onOpen: () => undefined,
  onEdit: () => undefined,
  onStopSleep: () => undefined,
  onStopBreast: () => undefined,
  onAvatar: () => undefined,
  onEditBirth: () => undefined,
};

const stripHours = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

test("home day strip shows even hours and the current-time mark", () => {
  const html = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi(),
  );
  for (const hour of stripHours) {
    assert.match(html, new RegExp(`>${hour}<`));
  }
  assert.match(html, /data-now-mark="true"/);
});

test("DayStrip draws crib sleeps, breast spans, a dose, and the now line", () => {
  const now = new Date(2026, 8, 28, 18, 9, 0);
  const day = timelineDays(sampleState().entries, now, "all", null, "pt").find(
    (strip) => strip.key === "2026-09-28",
  );
  assert.ok(day);
  const html = renderToStaticMarkup(
    <DayStrip day={day} showNow nowMinute={18 * 60 + 9} />,
  );
  assert.match(html, /daybook-strip-bar-sleep/);
  assert.match(html, /data-strip-icon="true"/);
  assert.match(html, /daybook-strip-breast/);
  assert.match(html, /daybook-strip-mark-medicine/);
  assert.match(html, /lucide-moon/);
  assert.match(html, /lucide-sun/);
  assert.match(html, /data-now-mark="true"/);
});

test("DayStrip omits the current-time mark when showNow is false", () => {
  const day = timelineDays([], monday, "all", null)[0];
  const html = renderToStaticMarkup(
    <DayStrip day={day} showNow={false} />,
  );
  assert.doesNotMatch(html, /data-now-mark="true"/);
});

test("home header uses the green oklch color", () => {
  const html = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi(),
  );
  assert.match(html, /oklch\(0\.62_0\.14_145\)/);
});

test("home open timers show a colored stop icon in Portuguese and English", () => {
  const breastStart = new Date(2026, 8, 28, 11, 59, 16);
  const breastStore = startSide(emptyState(), "left", breastStart);
  const sleepStore = startSleep(breastStore, new Date(2026, 8, 28, 12, 0, 0));
  const pt = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi({ store: sleepStore }),
  );
  assert.match(pt, /data-action="stop-timer" data-kind="sleep"/);
  assert.match(pt, /data-action="stop-timer" data-kind="breast"/);
  assert.match(pt, /daybook-timer-stop-sleep/);
  assert.match(pt, /daybook-timer-stop-breast/);
  assert.match(pt, /aria-label="Parar"/);
  const en = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi({ store: { ...sleepStore, locale: "en" } }),
  );
  assert.match(en, /aria-label="Stop"/);
});

test("shell and home show English nav and copy while account keeps language names", () => {
  const enStore = { ...emptyState(), locale: "en" as const };
  const shell = renderWithApi(<DaybookShell />, fakeApi({ store: enStore }));
  assert.match(shell, />Home</);
  assert.match(shell, />Timeline</);
  assert.match(shell, />Account</);
  assert.doesNotMatch(shell, />Statistics</);
  assert.doesNotMatch(shell, />Development</);
  const home = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi({ store: enStore }),
  );
  assert.match(home, /Sleep predictions/);
  assert.match(home, /Nap time follows the baby/);
  const timeline = renderWithApi(
    <TimelineScreen
      filter="all"
      onFilter={() => undefined}
      pinnedDay={null}
      onPickDay={() => undefined}
    />,
    fakeApi({ store: enStore }),
  );
  assert.match(timeline, />Timeline</);
  const account = renderWithApi(<AccountScreen />, fakeApi({ store: enStore }));
  assert.match(account, />Português</);
  assert.match(account, />English</);
});

test("breast idle screen shows title and side starts in Portuguese and English", () => {
  const pt = renderWithApi(
    <BreastScreen onClose={() => undefined} />,
    fakeApi(),
  );
  assert.match(pt, /Amamentação/);
  assert.match(pt, />\(E\) Iniciar</);
  assert.match(pt, />\(D\) Iniciar</);
  const en = renderWithApi(
    <BreastScreen onClose={() => undefined} />,
    fakeApi({ store: { ...emptyState(), locale: "en" } }),
  );
  assert.match(en, /Breastfeeding/);
  assert.match(en, />\(L\) Start</);
  assert.match(en, />\(R\) Start</);
});

test("breast running screen shows stop on the left and resume on the right", () => {
  const breastStart = new Date(2026, 8, 28, 11, 0, 0);
  const store = startSide(emptyState(), "left", breastStart);
  const pt = renderWithApi(
    <BreastScreen onClose={() => undefined} />,
    fakeApi({ store }),
  );
  const ptButtons = [...pt.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)]
    .map((match) => match[1].replace(/<[^>]+>/g, "").trim())
    .filter((label) => label === "(E) Parar" || label === "(D) Retomar");
  assert.deepEqual(ptButtons, ["(E) Parar", "(D) Retomar"]);
  const en = renderWithApi(
    <BreastScreen onClose={() => undefined} />,
    fakeApi({ store: { ...store, locale: "en" } }),
  );
  const enButtons = [...en.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)]
    .map((match) => match[1].replace(/<[^>]+>/g, "").trim())
    .filter((label) => label === "(L) Stop" || label === "(R) Resume");
  assert.deepEqual(enButtons, ["(L) Stop", "(R) Resume"]);
});

test("paused breast pause is a duration input that does not grow with the clock", () => {
  const start = new Date(2026, 8, 28, 11, 59, 16);
  const paused = new Date(2026, 8, 28, 12, 0, 0);
  let store = startSide(emptyState(), "left", start);
  const breast = store.entries[0];
  assert.equal(breast.kind, "breast");
  store = pauseBreast(store, breast.id, paused);
  const later = paused.getTime() + 10 * 60_000;
  const html = renderWithApi(
    <BreastScreen onClose={() => undefined} />,
    fakeApi({ store, now: later }),
  );
  assert.match(html, />Pausa</);
  assert.match(html, /id="breast-pause"/);
  assert.match(html, /type="time"/);
  assert.match(html, /value="00:00:00"/);
  assert.match(html, />44seg</);
  assert.doesNotMatch(html, />10min</);
});

test("running sleep screen shows live duration, start edit, and Em curso ellipsis", () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const store = startSleep(emptyState(), start);
  const html = renderWithApi(
    <SleepScreen onClose={() => undefined} />,
    fakeApi({ store, now: mondayMs }),
  );
  assert.match(html, />2h</);
  assert.match(html, /type="datetime-local"/);
  assert.match(html, /Em curso\.\.\./);
});

test("finished sleep screen shows start and end datetimes", () => {
  const start = new Date(2026, 8, 28, 17, 14, 0);
  const end = new Date(2026, 8, 28, 17, 14, 47);
  let store = startSleep(emptyState(), start);
  const sleep = openSleep(store);
  assert.ok(sleep);
  store = stopSleep(store, sleep.id, end);
  const html = renderWithApi(
    <SleepScreen entryId={sleep.id} onClose={() => undefined} />,
    fakeApi({ store, now: end.getTime() }),
  );
  assert.match(html, />Começou</);
  assert.match(html, />Terminou</);
  assert.match(html, />47seg</);
  assert.equal(html.match(/type="datetime-local"/g)?.length, 2);
  assert.match(html, /value="2026-09-28T17:14"/);
});

test("medicine instant screen shows the form fields and no running timer copy", () => {
  const html = renderWithApi(
    <InstantScreen kind="medicine" onClose={() => undefined} />,
    fakeApi(),
  );
  assert.match(html, /inputMode="decimal"/);
  assert.match(html, />Nome</);
  assert.match(html, /type="datetime-local"/);
  assert.match(html, /<textarea/);
  assert.match(html, />gotas</);
  assert.match(html, />ml</);
  assert.doesNotMatch(html, /Em curso/);
  assert.doesNotMatch(html, /In progress/);
});

test("diaper instant screen shows the spec choice labels in Portuguese and English", () => {
  const pt = renderWithApi(
    <InstantScreen kind="diaper" onClose={() => undefined} />,
    fakeApi(),
  );
  assert.match(pt, />Molhada</);
  assert.match(pt, />Suja</);
  assert.match(pt, />Ambas</);
  const en = renderWithApi(
    <InstantScreen kind="diaper" onClose={() => undefined} />,
    fakeApi({ store: { ...emptyState(), locale: "en" } }),
  );
  assert.match(en, />Wet</);
  assert.match(en, />Dirty</);
  assert.match(en, />Both</);
});

test("timeline shows five glyph classes and no download or upsell chrome", () => {
  const html = renderWithApi(
    <TimelineScreen
      filter="all"
      onFilter={() => undefined}
      pinnedDay={null}
      onPickDay={() => undefined}
    />,
    fakeApi(),
  );
  assert.doesNotMatch(html, /aria-label="Download"/);
  for (const kind of ["sleep", "breast", "medicine", "diaper", "health"]) {
    assert.match(html, new RegExp(`daybook-glyph-${kind}`));
  }
  assert.doesNotMatch(html, /Experimente grátis/i);
  assert.doesNotMatch(html, /paywall/i);
  assert.doesNotMatch(html, /crown/i);
});

test("baby dialog form shows name and birth date fields", () => {
  const html = renderWithApi(
    <BabyDialogForm
      baby={{ name: "", birthDate: null }}
      locale="pt"
      now={mondayMs}
      onClose={() => undefined}
    />,
    fakeApi(),
  );
  assert.match(html, /type="date"/);
  assert.match(html, /id="daybook-baby-birth"/);
  assert.match(html, /maxLength="80"/);
});

test("home avatar button is marked for editing the baby", () => {
  const html = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi(),
  );
  assert.match(html, /data-action="edit-baby"/);
});
