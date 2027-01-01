"use client";

import { useState, type ReactNode } from "react";
import { DayRoutine } from "@/naptap/day/day-routine.tsx";
import { tryNap, type DaySimulation } from "@/naptap/domain/day-plan.ts";
import { dayRoutine } from "@/naptap/domain/day-routine.ts";
import { referenceAge, resolveAge } from "@/naptap/domain/routine.ts";
import type { SleepEntry, SleepKind } from "@/naptap/domain/types.ts";
import { RoutineFigures } from "@/naptap/routine/routine-figures.tsx";
import { WakeWindowRows } from "@/naptap/routine/wake-window-rows.tsx";
import { TodayPlan } from "@/naptap/today/today-plan.tsx";
import { ComponentCard, State } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";

const at = (hour: number, minute: number, day = 28) => new Date(2026, 8, day, hour, minute);
const sleep = (id: string, start: Date, end: Date | null, sleepKind: SleepKind): SleepEntry => ({
  id,
  kind: "sleep",
  startedAt: start.toISOString(),
  endedAt: end?.toISOString() ?? null,
  sleepKind,
  note: "",
});

const ROUTINE = resolveAge(referenceAge(8), []);
const LAST_NIGHT = sleep("plan-last-night", at(17, 50, 27), at(6, 8), "night");
const NAP_1 = sleep("plan-nap-1", at(8, 43), at(9, 58), "nap");
const NAP_2 = sleep("plan-nap-2", at(13, 13), at(14, 28), "nap");
const NAP_2_OPEN = sleep("plan-nap-open", at(13, 13), null, "nap");
const SHORT_NAP_2 = tryNap(null, 1, { lengthMs: 45 * 60_000 }, at(11, 0));

function Plan({ entries, now, tried = null }: { entries: SleepEntry[]; now: Date; tried?: DaySimulation | null }) {
  const { locale } = useDesign();
  const [simulation, setSimulation] = useState(tried);
  return (
    <div className="naptap-design-fill">
      <TodayPlan
        entries={entries}
        routine={ROUTINE}
        simulation={simulation}
        now={now}
        locale={locale}
        onSimulate={setSimulation}
        onEdit={() => {}}
        onWake={() => {}}
      />
    </div>
  );
}

export function DayPlanCardStates() {
  return (
    <ComponentCard id="day-plan">
      <State label="Just awake" note="Live: tap a nap still due to try another length or start">
        <Plan entries={[LAST_NIGHT]} now={at(6, 30)} />
      </State>
      <State label="A nap done" note="Solid and as logged, its pencil opens its entry; the rest counts on from it">
        <Plan entries={[LAST_NIGHT, NAP_1]} now={at(11, 0)} />
      </State>
      <State label="Trying a day" note="A nap tried shorter: Simulação until Repor, and the night comes forward">
        <Plan entries={[LAST_NIGHT, NAP_1]} now={at(11, 0)} tried={SHORT_NAP_2} />
      </State>
      <State label="A nap running" note="It breathes as the Sono tile does, and its stop ends it. Live: tap the rest to try another length; its start is in the log, behind the link">
        <Plan entries={[LAST_NIGHT, NAP_1, NAP_2_OPEN]} now={at(13, 50)} />
      </State>
      <State label="A nap running, tried shorter" note="It is due to end earlier, and the night comes forward">
        <Plan entries={[LAST_NIGHT, NAP_1, NAP_2_OPEN]} now={at(13, 50)} tried={SHORT_NAP_2} />
      </State>
      <State label="Naps done" note="Only the night is due, one wake window after the last nap">
        <Plan entries={[LAST_NIGHT, NAP_1, NAP_2]} now={at(17, 20)} />
      </State>
      <State label="Awake in the night" note="Nothing runs, so it neither breathes nor stops; its pencil opens the first stretch">
        <Plan
          entries={[LAST_NIGHT, NAP_1, NAP_2, sleep("plan-night-first", at(17, 43), at(18, 15), "night")]}
          now={at(18, 30)}
        />
      </State>
      <State label="Night running" note="It breathes, and its stop ends it; the rest opens its entry">
        <Plan
          entries={[LAST_NIGHT, NAP_1, NAP_2, sleep("plan-night", at(17, 43), null, "night")]}
          now={at(18, 30)}
        />
      </State>
    </ComponentCard>
  );
}

const TONIGHT = sleep("plan-tonight", at(17, 43), at(6, 30, 29), "night");
const SHORT_NAPS = [8, 10, 12, 14, 16].map((hour) => sleep(`plan-short-${hour}`, at(hour, 5), at(hour, 45), "nap"));

function Routine({ entries, now = at(12, 0, 30) }: { entries: SleepEntry[]; now?: Date }) {
  const { locale } = useDesign();
  return (
    <div className="naptap-journal naptap-design-fill">
      <DayRoutine steps={dayRoutine(entries, at(0, 0), now)} locale={locale} onEdit={() => {}} />
    </div>
  );
}

export function DayRoutineCard() {
  return (
    <ComponentCard id="day-routine">
      <State label="A past day" note="The night counts whole, up to when the baby woke the next morning">
        <Routine entries={[LAST_NIGHT, NAP_1, NAP_2, TONIGHT]} />
      </State>
      <State label="Today, awake" note="It ends at now: what is still due is Plano de hoje's">
        <Routine entries={[LAST_NIGHT, NAP_1]} now={at(11, 0)} />
      </State>
      <State label="Today, asleep" note="The running sleep is the last step, its length so far">
        <Routine entries={[LAST_NIGHT, NAP_1, sleep("plan-nap-open", at(13, 13), null, "nap")]} now={at(13, 50)} />
      </State>
      <State label="No wake-up and no night logged" note="Only what is in the log">
        <Routine entries={[NAP_1, NAP_2]} />
      </State>
      <State label="Many naps" note="It scrolls sideways, and the edge fades">
        <Routine entries={[LAST_NIGHT, ...SHORT_NAPS, TONIGHT]} />
      </State>
    </ComponentCard>
  );
}

const FigureCard = ({ children }: { children: ReactNode }) => (
  <div className="naptap-design-fill">
    <div className="naptap-glass naptap-edit-card">{children}</div>
  </div>
);

function WakeWindowForm() {
  const { locale } = useDesign();
  const reference = ROUTINE.values.wakeWindow;
  const [wakeWindow, setWakeWindow] = useState({ ...reference, min: 150 });
  return (
    <WakeWindowRows
      id="design-wake-window"
      wakeWindow={wakeWindow}
      reference={reference}
      locale={locale}
      onChange={setWakeWindow}
    />
  );
}

export function RoutineFiguresCard() {
  const { locale } = useDesign();
  const own = resolveAge(referenceAge(8), [{ fromMonth: 8, wakeWindow: { min: 150, max: 210 } }]);
  return (
    <ComponentCard id="routine-figures">
      <State label="The reference">
        <FigureCard>
          <RoutineFigures routine={ROUTINE} locale={locale} />
        </FigureCard>
      </State>
      <State label="First window adjusted" note="Each window has its own Ajustado">
        <FigureCard>
          <RoutineFigures routine={own} locale={locale} />
        </FigureCard>
      </State>
      <State label="Being adjusted" note="Live: a length opens its wheels under the row">
        <FigureCard>
          <WakeWindowForm />
        </FigureCard>
      </State>
    </ComponentCard>
  );
}
