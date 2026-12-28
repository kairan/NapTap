"use client";

import type { ReactNode } from "react";
import { stateAfter } from "@/naptap/domain/change.ts";
import { runningTimer } from "@/naptap/domain/log/custom.ts";
import { openSleep } from "@/naptap/domain/log/sleep.ts";
import { isAsleep } from "@/naptap/domain/now-state.ts";
import { quickLog, type QuickAction } from "@/naptap/domain/quick-log.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import { DiaperPanel } from "@/naptap/today/instant-panels.tsx";
import { orbTimes } from "@/naptap/today/orb-times.ts";
import { QuickOrbs } from "@/naptap/today/quick-orbs.tsx";
import { RecentList } from "@/naptap/today/recent-list.tsx";
import { SleepPanel } from "@/naptap/today/sleep-panel.tsx";
import { ComponentCard, State, Step, Steps } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";
import { DESIGN_NOW, designState, todayView } from "./fixtures.ts";
import { LiveToday } from "./live-screens.tsx";

const noop = () => {};

const PANEL_IDS = {
  sleep: "flow-sleep",
  breast: "flow-breast",
  diaper: "flow-diaper",
  medicine: "flow-medicine",
  health: "flow-health",
  custom: "flow-custom",
};

const after = (state: LogState, action: QuickAction) => stateAfter(state, quickLog(state, action, DESIGN_NOW).change);

/**
 * The top of Hoje for one log: the tiles, the panel under them if one is open, and the first
 * rows of the list. Each step of a flow is the log after the tap before it, run through the
 * app's own quickLog, so the frames are what the app shows.
 */
function TodayCrop({
  store,
  open = null,
  panel = null,
  confirmKey = null,
  rows = 3,
}: {
  store: LogState;
  open?: "sleep" | "diaper" | null;
  panel?: ReactNode;
  confirmKey?: string | null;
  rows?: number;
}) {
  const view = todayView(store);
  return (
    <div className="naptap-home naptap-design-crop">
      <section>
        <QuickOrbs
          locale={store.locale}
          eventTypes={store.eventTypes}
          asleep={isAsleep(view.state)}
          feeding={view.state.kind === "feeding"}
          openPanel={open}
          customTypeId={null}
          panelIds={PANEL_IDS}
          confirmKey={confirmKey}
          times={orbTimes(store.entries, DESIGN_NOW, store.locale)}
          hasPriorMedicine
          hasPriorHealth
          isTimerRunning={(typeId) => runningTimer(store, typeId) !== null}
          opensForm={() => false}
          onTogglePanel={noop}
          onMedicine={noop}
          onHealth={noop}
          onCustom={noop}
          onNewType={noop}
        />
        {panel}
      </section>
      <RecentList locale={store.locale} items={view.recent.slice(0, rows)} onEdit={noop} onStop={noop} onSeeDay={noop} />
    </div>
  );
}

function sleepPanel(store: LogState) {
  const state = todayView(store).state;
  return (
    <SleepPanel
      id={PANEL_IDS.sleep}
      locale={store.locale}
      now={DESIGN_NOW}
      asleep={isAsleep(state)}
      runningSleep={openSleep(store)}
      lastSleep={null}
      onTimer={noop}
      onOpenLogger={noop}
    />
  );
}

export function OneTapFlow() {
  const { locale } = useDesign();
  const idle = designState("idle", locale);
  const logged = after(idle, { type: "diaper", condition: "wet" });
  return (
    <ComponentCard id="flow-one-tap" wide>
      <Steps>
        <Step n={1} caption="Hoje at rest. The list's top row is the last thing logged.">
          <TodayCrop store={idle} />
        </Step>
        <Step n={2} caption="A tap on Fralda opens its panel under the tiles.">
          <TodayCrop
            store={idle}
            open="diaper"
            rows={1}
            panel={<DiaperPanel id={PANEL_IDS.diaper} locale={locale} onLog={noop} onOpenLogger={noop} />}
          />
        </Step>
        <Step n={3} caption="Molhada logs and folds the panel. The tile flashes a check; no toast, no Desfazer.">
          <TodayCrop store={logged} confirmKey="diaper" />
        </Step>
        <Step n={4} caption="The new row at the top is the confirmation. A wrong tap is fixed from that row's logger.">
          <TodayCrop store={logged} rows={4} />
        </Step>
      </Steps>
      <State label="Try it" note="Hoje over a log in memory: tap the tiles">
        <LiveToday />
      </State>
    </ComponentCard>
  );
}

export function TimerFlow() {
  const { locale } = useDesign();
  const idle = designState("idle", locale);
  const started = after(idle, { type: "start-sleep" });
  const sleeping = designState("sleeping", locale);
  const stopped = after(sleeping, { type: "stop-sleep" });
  return (
    <ComponentCard id="flow-timer" wide>
      <Steps>
        <Step n={1} caption="Sono opens its panel: Dormir agora, and Mais detalhes for the full page.">
          <TodayCrop store={idle} open="sleep" rows={1} panel={sleepPanel(idle)} />
        </Step>
        <Step n={2} caption="Dormir agora starts the sleep. The panel stays open on Acordou, the tile rings, and the list gains a running row.">
          <TodayCrop store={started} open="sleep" rows={1} panel={sleepPanel(started)} />
        </Step>
        <Step n={3} caption="Minutes later the row counts seconds and carries its round stop button, so the panel can be closed.">
          <TodayCrop store={sleeping} rows={2} />
        </Step>
        <Step n={4} caption="Acordou, or the row's stop, ends it: the row shows its span and the ring stops.">
          <TodayCrop store={stopped} rows={2} />
        </Step>
      </Steps>
    </ComponentCard>
  );
}
