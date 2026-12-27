"use client";

import { useState } from "react";
import { DaySummary } from "@/naptap/day/day-summary.tsx";
import { LiveCards } from "@/naptap/day/live-cards.tsx";
import { liveSessions } from "@/naptap/day/live-sessions.ts";
import { TimelineScreen } from "@/naptap/day/timeline-screen.tsx";
import { DayViewSwitch } from "@/naptap/day/view-switch";
import { t } from "@/naptap/i18n.ts";
import { CurrentState } from "@/naptap/today/current-state.tsx";
import { RecentList } from "@/naptap/today/recent-list.tsx";
import { SleepCards } from "@/naptap/today/sleep-cards.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import type { ActivityKind, LogState } from "@/naptap/domain/types.ts";
import type { Bedtime } from "@/naptap/domain/bedtime.ts";
import type { NapAllowance } from "@/naptap/domain/nap-total.ts";
import { ComponentCard, Phone, State } from "./board-parts.tsx";
import { DesignLog, useDesign } from "./design-log.tsx";
import { DESIGN_NOW, designState, todayView, type DesignScenario } from "./fixtures.ts";

const noop = () => {};

function useScenario(scenario: DesignScenario): LogState {
  const { locale } = useDesign();
  return designState(scenario, locale);
}

function Recent({ scenario, rows = 4 }: { scenario: DesignScenario; rows?: number }) {
  const store = useScenario(scenario);
  const { recent } = todayView(store);
  return (
    <div className="naptap-design-fill">
      <RecentList locale={store.locale} items={recent.slice(0, rows)} onEdit={noop} onStop={noop} onSeeDay={noop} />
    </div>
  );
}

export function RecentCard() {
  return (
    <ComponentCard id="recent">
      <State label="Instants and spans" note="Newest first; a finished span says how long it lasted beside its times, a diaper what it held">
        <Recent scenario="idle" />
      </State>
      <State label="Sleep running" note="Em curso, seconds, round stop button">
        <Recent scenario="sleeping" rows={3} />
      </State>
      <State label="Feed running">
        <Recent scenario="feeding" rows={3} />
      </State>
      <State label="Feed paused" note="The stop button does not pulse">
        <Recent scenario="feed-paused" rows={3} />
      </State>
      <State label="Custom timer running" note="Every timer, custom ones too">
        <Recent scenario="timer" rows={3} />
      </State>
    </ComponentCard>
  );
}

/** `noNight` takes out every sleep up to noon, so there is no morning to count a plan from. */
function Now({ scenario, noNight = false }: { scenario: DesignScenario; noNight?: boolean }) {
  const full = useScenario(scenario);
  const noonMs = new Date(DESIGN_NOW).setHours(12, 0, 0, 0);
  const store = noNight
    ? { ...full, entries: full.entries.filter((entry) => entry.kind !== "sleep" || Date.parse(entry.startedAt) >= noonMs) }
    : full;
  const view = todayView(store);
  return (
    <div className="naptap-home naptap-design-now">
      <CurrentState
        locale={store.locale}
        journal={view.journal}
        eventTypes={store.eventTypes}
        hint={view.hint}
        wakeBand={view.wakeBand}
        nextSleep={view.nextSleep}
        state={view.state}
        cards={
          view.bedtime ? (
            <SleepCards locale={store.locale} napTotal={view.naps} allowance={view.allowance} bedtime={view.bedtime} />
          ) : null
        }
      />
    </div>
  );
}

export function StateCard() {
  return (
    <ComponentCard id="state">
      <State label="Awake" note="Wake-window band on the day bar; Plano de hoje, below the circles, has the hours">
        <Now scenario="idle" />
      </State>
      <State label="Awake, with no plan" note="No night logged: the sleep cards, and Próximo sono">
        <Now scenario="idle" noNight />
      </State>
      <State label="Asleep" note="The hint yields during a sleep">
        <Now scenario="sleeping" />
      </State>
      <State label="Feeding">
        <Now scenario="feeding" />
      </State>
      <State label="Empty log" note="No birth date either: the day bar, the sun, and cards with no hour">
        <Now scenario="empty" />
      </State>
    </ComponentCard>
  );
}

const MIN = 60_000;

// Each state's figures are written here rather than taken from the sample day, so every state shows.
export function SleepCardsCard() {
  const { locale } = useDesign();
  const range = { minMs: 150 * MIN, maxMs: 210 * MIN };
  const cards = (
    naps: { count: number; ms: number },
    allowance: NapAllowance | null,
    bedtime: Bedtime,
  ) => (
    <div className="naptap-home naptap-design-fill">
      <SleepCards locale={locale} napTotal={naps} allowance={allowance} bedtime={bedtime} />
    </div>
  );
  return (
    <ComponentCard id="sleep-cards">
      <State label="Night started" note="Past midnight, also through a waking">
        {cards({ count: 0, ms: 0 }, { ...range, place: "under", leftMs: 210 * MIN }, { kind: "started" })}
      </State>
      <State label="No night logged" note="Nothing to count the day from. Under the minimum: coral, and the line names it">
        {cards({ count: 3, ms: 142 * MIN }, { ...range, place: "under", leftMs: 68 * MIN }, { kind: "no-wake" })}
      </State>
      <State label="Inside the nap time" note="Sobra: what is left before its top">
        {cards({ count: 2, ms: 165 * MIN }, { ...range, place: "inside", leftMs: 45 * MIN }, { kind: "no-wake" })}
      </State>
      <State label="Over the maximum">
        {cards({ count: 4, ms: 225 * MIN }, { ...range, place: "over", leftMs: 0 }, { kind: "no-wake" })}
      </State>
      <State label="No birth date" note="No nap time and no hour">
        {cards({ count: 1, ms: 40 * MIN }, null, { kind: "needs-birth-date" })}
      </State>
    </ComponentCard>
  );
}

function Live({ scenario }: { scenario: DesignScenario }) {
  const store = useScenario(scenario);
  const lives = liveSessions(todayView(store).state, store.entries, DESIGN_NOW, true, store.locale);
  return (
    <div className="naptap-journal naptap-design-fill">
      <LiveCards locale={store.locale} lives={lives} onEdit={noop} onQuickLog={noop} />
    </div>
  );
}

export function LiveCard() {
  return (
    <ComponentCard id="live">
      <State label="Sleeping">
        <Live scenario="sleeping" />
      </State>
      <State label="Feeding">
        <Live scenario="feeding" />
      </State>
      <State label="Feed paused" note="No side runs, so Terminar does not pulse">
        <Live scenario="feed-paused" />
      </State>
    </ComponentCard>
  );
}

export function SummaryCard() {
  const idle = useScenario("idle");
  const empty = useScenario("empty");
  return (
    <ComponentCard id="summary">
      <State label="A full day">
        <div className="naptap-journal naptap-design-fill">
          <DaySummary locale={idle.locale} totals={todayView(idle).journal.totals} />
        </div>
      </State>
      <State label="Nothing logged">
        <div className="naptap-journal naptap-design-fill">
          <DaySummary locale={empty.locale} totals={todayView(empty).journal.totals} />
        </div>
      </State>
    </ComponentCard>
  );
}

const FILTER_KINDS: ActivityKind[] = ["sleep", "breast", "diaper"];

// Mirrors one chip of the filter row in src/naptap/day/timeline-screen.tsx (drawn inline there):
// same classes, aria-pressed and is-dim, so day.css styles it as on Semana.
function FilterChips({ picked }: { picked: ActivityKind | null }) {
  const { locale } = useDesign();
  return (
    <div className="naptap-week-filters">
      {FILTER_KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          aria-pressed={picked === kind}
          className={`naptap-week-chip naptap-kind-${kind}${picked === null || picked === kind ? "" : " is-dim"}`}
        >
          <ActivityGlyph kind={kind} size="row" />
          <span>{t(locale, kind === "diaper" ? "diaper.title" : `orb.${kind}`)}</span>
        </button>
      ))}
    </div>
  );
}

function LiveTimeline() {
  const { locale } = useDesign();
  const [filter, setFilter] = useState("all");
  const [pinnedDay, setPinnedDay] = useState<string | null>(null);
  return (
    <TimelineScreen
      filter={filter}
      onFilter={setFilter}
      pinnedDay={pinnedDay}
      onPickDay={setPinnedDay}
      viewSwitch={<DayViewSwitch locale={locale} view="week" onView={noop} />}
    />
  );
}

export function FilterChipCard() {
  return (
    <ComponentCard id="filter-chip">
      <State label="All shown">
        <FilterChips picked={null} />
      </State>
      <State label="One picked" note="aria-pressed; the rest fade">
        <FilterChips picked="breast" />
      </State>
      <State label="On Semana, live" note="The real screen, from the fixture log">
        <Phone>
          <DesignLog>
            <LiveTimeline />
          </DesignLog>
        </Phone>
      </State>
    </ComponentCard>
  );
}
