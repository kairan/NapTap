import assert from "node:assert/strict";
import { test } from "vitest";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import HomePage from "@/app/(home)/page";
import LegacyPage from "@/app/legacy/page";
import { daybookRedirects } from "@/lib/daybook-redirects";
import nextConfig from "../../next.config";
import { DaybookApp } from "@/daybook/app";
import { AccountScreen } from "@/daybook/account-screen";
import { babyInitial } from "@/daybook/baby-initial.ts";
import { BreastScreen } from "@/daybook/breast-screen";
import { HomeScreen } from "@/daybook/home-screen";
import { noteCounterLabel } from "@/daybook/note-counter.ts";
import { createInstant, startSleep } from "@/daybook/log.ts";
import { emptyState } from "@/daybook/storage.ts";
import { DaybookShell } from "@/daybook/shell";
import { SleepScreen } from "@/daybook/sleep-screen";
import {
  DaybookTestProvider,
  type DaybookApi,
} from "@/daybook/store.tsx";
import { TimelineScreen } from "@/daybook/timeline-screen";
import { NapTapApp } from "@/components/naptap-app";
import { t } from "@/daybook/i18n.ts";

const mondayMs = new Date(2026, 8, 28, 12, 0, 0).getTime();

function childType(element: ReactElement): string {
  const type = element.type as { name?: string; displayName?: string };
  return type.name ?? type.displayName ?? "";
}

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

test("noteCounterLabel shows 0/3000 and caps at 3000/3000", () => {
  assert.equal(noteCounterLabel(0), "0/3000");
  assert.equal(noteCounterLabel(3000), "3000/3000");
  assert.equal(noteCounterLabel(5000), "3000/3000");
});

test("babyInitial returns I for Isaac and null for blank names", () => {
  assert.equal(babyInitial("Isaac"), "I");
  assert.equal(babyInitial(""), null);
  assert.equal(babyInitial("   "), null);
});

test("/ page module renders DaybookApp", () => {
  assert.equal(childType(HomePage()), "DaybookApp");
  const html = renderToStaticMarkup(createElement(DaybookApp));
  assert.match(html, /daybook/);
});

test("/legacy page module renders NapTapApp and not DaybookApp", () => {
  assert.equal(childType(LegacyPage()), "NapTapApp");
  assert.notEqual(childType(LegacyPage()), "DaybookApp");
  const html = renderToStaticMarkup(createElement(NapTapApp));
  assert.doesNotMatch(html, /data-app="daybook"/);
});

test("daybook legacy URLs redirect permanently to / without preserving path", async () => {
  assert.equal(daybookRedirects[1].destination, "/");
  assert.equal(typeof nextConfig.redirects, "function");
  const redirects = await nextConfig.redirects!();
  assert.deepEqual(redirects, daybookRedirects);
});

test("home in Portuguese shows the prediction card without a clock time", () => {
  const html = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi(),
  );
  assert.match(html, /Previsões de sono/);
  assert.match(html, /A hora da soneca segue a idade do bebé\./);
  const card = html.match(
    /<section class="rounded-xl border bg-card p-4">[\s\S]*?<\/section>/,
  )?.[0];
  assert.ok(card);
  assert.doesNotMatch(card!, /\d{1,2}:\d{2}/);
});

test("home header shows Isaac and the initial I", () => {
  const html = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi({
      store: {
        ...emptyState(),
        baby: { name: "Isaac", birthDate: null },
      },
    }),
  );
  assert.match(html, /Isaac/);
  assert.match(html, />I</);
  assert.doesNotMatch(html, /aria-label="Search"/);
  assert.doesNotMatch(html, /aria-label="Notifications"/);
});

test("home header omits a letter initial for an empty baby name", () => {
  const html = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi({
      store: {
        ...emptyState(),
        baby: { name: "   ", birthDate: null },
      },
    }),
  );
  assert.doesNotMatch(html, />I</);
  assert.match(html, /lucide-user/);
});

test("account screen shows only Português and English choices", () => {
  const html = renderWithApi(<AccountScreen />, fakeApi());
  assert.match(html, />Português</);
  assert.match(html, />English</);
  assert.equal((html.match(/>Português</g) ?? []).length, 1);
  assert.equal((html.match(/>English</g) ?? []).length, 1);
  assert.equal((html.match(/<button/g) ?? []).length, 2);
  assert.match(html, /aria-pressed="true"[^>]*>Português/);
});

test("sleep idle screen shows Portuguese and English copy", () => {
  const pt = renderWithApi(<SleepScreen onClose={() => undefined} />, fakeApi());
  assert.match(pt, /A dormir/);
  assert.match(pt, />Iniciar</);
  const en = renderWithApi(
    <SleepScreen onClose={() => undefined} />,
    fakeApi({ store: { ...emptyState(), locale: "en" } }),
  );
  assert.match(en, />Sleep</);
  assert.match(en, />Start</);
});

test("running sleep screen shows Em curso ellipsis and a note counter", () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const store = startSleep(emptyState(), start);
  const html = renderWithApi(
    <SleepScreen onClose={() => undefined} />,
    fakeApi({ store, now: mondayMs }),
  );
  assert.match(html, /Em curso\.\.\./);
  assert.match(html, /\d+\/3000/);
  assert.doesNotMatch(html, /data-inert="true"/);
});

test("breast idle screen shows Portuguese side start labels", () => {
  const html = renderWithApi(
    <BreastScreen onClose={() => undefined} />,
    fakeApi(),
  );
  assert.match(html, />\(E\) Iniciar</);
  assert.match(html, />\(D\) Iniciar</);
});

test("timeline screen shows title, date input, hour labels, and no upsell", () => {
  const html = renderWithApi(
    <TimelineScreen
      filter="all"
      onFilter={() => undefined}
      pinnedDay={null}
      onPickDay={() => undefined}
    />,
    fakeApi(),
  );
  assert.match(html, /Linha de tempo/);
  assert.match(html, /<input type="date"/);
  for (const hour of [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]) {
    assert.match(html, new RegExp(`>${hour}<`));
  }
  assert.doesNotMatch(html, /Experimente grátis/i);
  assert.doesNotMatch(html, /paywall/i);
  assert.doesNotMatch(html, /syringe/i);
});

test("shell bottom nav shows home, timeline, and account", () => {
  const html = renderWithApi(<DaybookShell />, fakeApi());
  assert.match(html, />Início</);
  assert.match(html, />Linha de tempo</);
  assert.match(html, />Conta</);
  assert.doesNotMatch(html, />Estatísticas</);
  assert.doesNotMatch(html, />Desenvolvimento</);
});

test("shell shows recovered and save-failed notices", () => {
  const recovered = renderWithApi(
    <DaybookShell />,
    fakeApi({ recovered: true }),
  );
  assert.match(recovered, new RegExp(t("pt", "notice.recovered")));
  const saveError = renderWithApi(
    <DaybookShell />,
    fakeApi({ saveError: true }),
  );
  assert.match(saveError, />Não foi possível guardar neste telemóvel\.</);
});

test("shell shows the legacy NapTap hint with a link to /legacy", () => {
  const html = renderWithApi(
    <DaybookShell />,
    fakeApi({ showLegacyHint: true }),
  );
  assert.match(html, new RegExp(t("pt", "notice.legacyHint")));
  assert.match(html, /href="\/legacy"/);
});

test("shell and home no longer render the inert controls", () => {
  const shell = renderWithApi(<DaybookShell />, fakeApi());
  assert.doesNotMatch(shell, />Estatísticas</);
  assert.doesNotMatch(shell, />Desenvolvimento</);
  const at = new Date(2026, 8, 28, 13, 53, 0);
  const store = createInstant(
    emptyState(),
    {
      kind: "medicine",
      name: "Vitamina D",
      amount: 2,
      unit: "drops",
      at: at.toISOString(),
      note: "",
    },
    at,
  );
  const home = renderWithApi(
    <HomeScreen {...homeHandlers} />,
    fakeApi({ store }),
  );
  assert.doesNotMatch(home, /aria-label="Search"/);
  assert.doesNotMatch(home, /aria-label="Notifications"/);
  assert.doesNotMatch(home, /lucide-message-circle/);
  assert.doesNotMatch(home, /lucide-download/);
});

test("running sleep screen does not render group, attachments, or plus", () => {
  const start = new Date(2026, 8, 28, 10, 0, 0);
  const store = startSleep(emptyState(), start);
  const html = renderWithApi(
    <SleepScreen onClose={() => undefined} />,
    fakeApi({ store, now: mondayMs }),
  );
  assert.match(html, /Em curso/);
  assert.equal((html.match(/data-inert="true"/g) ?? []).length, 0);
  assert.doesNotMatch(html, /aria-label="Add"/);
});
