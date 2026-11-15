"use client";

import { useState } from "react";
import { DaySummary } from "@/naptap/day/day-summary.tsx";
import { LiveCards } from "@/naptap/day/live-cards.tsx";
import { liveSessions } from "@/naptap/day/live-sessions.ts";
import { TimelineScreen } from "@/naptap/day/timeline-screen.tsx";
import { DayViewSwitch } from "@/naptap/day/view-switch";
import { t } from "@/naptap/i18n.ts";
import { RecentList } from "@/naptap/today/recent-list.tsx";
import { SkyArc } from "@/naptap/today/sky-arc.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import type { ActivityKind, LogState } from "@/naptap/domain/types.ts";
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
      <State label="Instants and spans" note="Newest first; a diaper shows what it held">
        <Recent scenario="idle" />
      </State>
      <State label="Sleep running" note="Em curso, seconds, round stop button">
        <Recent scenario="sleeping" rows={3} />
      </State>
      <State label="Feed running">
        <Recent scenario="feeding" rows={3} />
      </State>
      <State label="Custom timer running" note="Every timer, custom ones too">
        <Recent scenario="timer" rows={3} />
      </State>
    </ComponentCard>
  );
}

function Arc({ scenario }: { scenario: DesignScenario }) {
  const store = useScenario(scenario);
  const view = todayView(store);
  return (
    <div className="naptap-home naptap-design-arc">
      <SkyArc
        locale={store.locale}
        journal={view.journal}
        hint={view.hint}
        wakeBand={view.wakeBand}
        nextSleep={view.nextSleep}
        state={view.state}
      />
    </div>
  );
}

export function StateCard() {
  return (
    <ComponentCard id="state">
      <State label="Awake" note="Wake-window band ahead of the sun, Próximo sono">
        <Arc scenario="idle" />
      </State>
      <State label="Asleep" note="The hint yields during a sleep">
        <Arc scenario="sleeping" />
      </State>
      <State label="Feeding">
        <Arc scenario="feeding" />
      </State>
      <State label="Empty log" note="Nothing to say: only the arc and the sun">
        <Arc scenario="empty" />
      </State>
    </ComponentCard>
  );
}

function Live({ scenario }: { scenario: DesignScenario }) {
  const store = useScenario(scenario);
  const lives = liveSessions(todayView(store).state, store.entries, DESIGN_NOW, true, store.locale);
  return (
    <div className="naptap-journal naptap-design-fill">
      <LiveCards locale={store.locale} lives={lives} onQuickLog={noop} />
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
