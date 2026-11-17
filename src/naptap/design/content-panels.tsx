"use client";

import { openBreast } from "@/naptap/domain/log/breast.ts";
import { runningTimer } from "@/naptap/domain/log/custom.ts";
import { openSleep } from "@/naptap/domain/log/sleep.ts";
import { latestHealthAtOrBefore, latestMedicineAtOrBefore } from "@/naptap/domain/quick-log.ts";
import { lastCustomAgo, lastRunLabel } from "@/naptap/domain/view.ts";
import { BreastPanel } from "@/naptap/today/breast-panel.tsx";
import { CustomPanel } from "@/naptap/today/custom-panel.tsx";
import { DiaperPanel, HealthPanel, MedicinePanel } from "@/naptap/today/instant-panels.tsx";
import { SleepPanel } from "@/naptap/today/sleep-panel.tsx";
import { ComponentCard, State } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";
import { DESIGN_NOW, DESIGN_NOW_MS, DESIGN_TYPES, designState } from "./fixtures.ts";

const noop = () => {};

// Each panel is fed what today-screen.tsx feeds it, worked out from the fixture log by the same
// domain functions, so a state here is a state the app can reach.
export function PanelCard() {
  const { locale } = useDesign();
  const idle = designState("idle", locale);
  const sleeping = designState("sleeping", locale);
  const feeding = designState("feeding", locale);
  const timing = designState("timer", locale);
  const medicine = latestMedicineAtOrBefore(idle, DESIGN_NOW);
  const health = latestHealthAtOrBefore(idle, DESIGN_NOW);
  const [bottle, bath, walk] = DESIGN_TYPES;
  return (
    <ComponentCard id="panel">
      <State label="Sono, awake" note="Last sleep, Dormir agora, Mais detalhes">
        <SleepPanel
          id="design-sleep-awake"
          locale={locale}
          now={DESIGN_NOW}
          asleep={false}
          runningSleep={null}
          lastSleep={lastRunLabel(idle.entries, "sleep", DESIGN_NOW, locale)}
          onTimer={noop}
          onOpenLogger={noop}
        />
      </State>
      <State label="Sono, asleep" note="Running: Acordou with the stop disc">
        <SleepPanel
          id="design-sleep-asleep"
          locale={locale}
          now={DESIGN_NOW}
          asleep
          runningSleep={openSleep(sleeping)}
          lastSleep={null}
          onTimer={noop}
          onOpenLogger={noop}
        />
      </State>
      <State label="Amamentação, idle" note="The next side filled">
        <BreastPanel
          id="design-breast-idle"
          locale={locale}
          feeding={false}
          feedSide={null}
          openFeed={null}
          nextSide="right"
          lastFeed={lastRunLabel(idle.entries, "breast", DESIGN_NOW, locale)}
          onTimer={noop}
          onOpenLogger={noop}
        />
      </State>
      <State label="Amamentação, feeding" note="Parar E ends the feed; Retomar D switches">
        <BreastPanel
          id="design-breast-feeding"
          locale={locale}
          feeding
          feedSide="left"
          openFeed={openBreast(feeding)}
          nextSide="right"
          lastFeed={null}
          onTimer={noop}
          onOpenLogger={noop}
        />
      </State>
      <State label="Amamentação, paused" note="A feed left paused keeps Terminar">
        <BreastPanel
          id="design-breast-paused"
          locale={locale}
          feeding
          feedSide={null}
          openFeed={openBreast(feeding)}
          nextSide="right"
          lastFeed={null}
          onTimer={noop}
          onOpenLogger={noop}
        />
      </State>
      <State label="Fralda" note="Logs and folds">
        <DiaperPanel id="design-diaper" locale={locale} onLog={noop} onOpenLogger={noop} />
      </State>
      {medicine ? (
        <State label="Remédio" note="Repeat the last dose">
          <MedicinePanel
            id="design-medicine"
            locale={locale}
            now={DESIGN_NOW_MS}
            prior={medicine}
            onRepeat={noop}
            onOpenLogger={noop}
          />
        </State>
      ) : null}
      {health ? (
        <State label="Saúde" note="Repeat the last note">
          <HealthPanel id="design-health" locale={locale} now={DESIGN_NOW_MS} prior={health} onRepeat={noop} onOpenLogger={noop} />
        </State>
      ) : null}
      <State label="Custom timer, stopped" note={bath.name}>
        <CustomPanel
          id="design-custom-stopped"
          locale={locale}
          type={bath}
          running={null}
          last={lastCustomAgo(idle.entries, bath.id, DESIGN_NOW, locale)}
          onTimer={noop}
          onRepeat={noop}
          onOpenLogger={noop}
        />
      </State>
      <State label="Custom timer, running" note={walk.name}>
        <CustomPanel
          id="design-custom-running"
          locale={locale}
          type={walk}
          running={runningTimer(timing, walk.id)}
          last={null}
          onTimer={noop}
          onRepeat={noop}
          onOpenLogger={noop}
        />
      </State>
      <State label="Custom instant" note={`${bottle.name}: repeat the last one`}>
        <CustomPanel
          id="design-custom-instant"
          locale={locale}
          type={bottle}
          running={null}
          last={lastCustomAgo(idle.entries, bottle.id, DESIGN_NOW, locale)}
          onTimer={noop}
          onRepeat={noop}
          onOpenLogger={noop}
        />
      </State>
    </ComponentCard>
  );
}
