"use client";

import { useState, type ReactNode } from "react";
import { dayPlan, tryNap, type DaySimulation } from "@/naptap/domain/day-plan.ts";
import { referenceAge, resolveAge } from "@/naptap/domain/routine.ts";
import type { SleepEntry, SleepKind } from "@/naptap/domain/types.ts";
import { NapEditor } from "@/naptap/routine/nap-editor.tsx";
import { RoutineFigures } from "@/naptap/routine/routine-figures.tsx";
import { WakeWindowRows } from "@/naptap/routine/wake-window-rows.tsx";
import { TodayPlan } from "@/naptap/today/today-plan.tsx";
import { DayPlanCard } from "@/naptap/ui/day-plan-card.tsx";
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

function Plan({ entries, now }: { entries: SleepEntry[]; now: Date }) {
  const { locale } = useDesign();
  const [simulation, setSimulation] = useState<DaySimulation | null>(null);
  const plan = dayPlan(entries, ROUTINE, now, simulation);
  if (plan.kind !== "plan") return null;
  return (
    <div className="naptap-design-fill">
      <DayPlanCard
        plan={plan}
        values={ROUTINE.values}
        now={now.getTime()}
        locale={locale}
        editor={(nap, index, id) => (
          <NapEditor
            id={id}
            nap={nap}
            now={now.getTime()}
            locale={locale}
            onTry={(edit) => setSimulation((current) => tryNap(current, index, edit, now))}
          />
        )}
      />
    </div>
  );
}

function PlanOnToday({ entries, now }: { entries: SleepEntry[]; now: Date }) {
  const { locale } = useDesign();
  const plan = dayPlan(entries, ROUTINE, now);
  if (plan.kind !== "plan") return null;
  return (
    <div className="naptap-design-fill">
      <TodayPlan plan={plan} values={ROUTINE.values} now={now.getTime()} locale={locale} onTryDay={() => {}} />
    </div>
  );
}

export function DayPlanCardStates() {
  return (
    <ComponentCard id="day-plan">
      <State label="Just awake" note="Live: tap a nap still due to try another length or start">
        <Plan entries={[LAST_NIGHT]} now={at(6, 30)} />
      </State>
      <State label="A nap done" note="Solid and as logged; the rest counts on from it">
        <Plan entries={[LAST_NIGHT, NAP_1]} now={at(11, 0)} />
      </State>
      <State label="On Hoje" note="Only shown: a nap still due has no pencil, and Simular opens Rotina">
        <PlanOnToday entries={[LAST_NIGHT, NAP_1]} now={at(11, 0)} />
      </State>
      <State label="A nap running">
        <Plan entries={[LAST_NIGHT, NAP_1, sleep("plan-nap-open", at(13, 13), null, "nap")]} now={at(13, 50)} />
      </State>
      <State label="Naps done" note="Only the night is due, one wake window after the last nap">
        <Plan entries={[LAST_NIGHT, NAP_1, NAP_2]} now={at(17, 20)} />
      </State>
      <State label="Night started">
        <Plan
          entries={[LAST_NIGHT, NAP_1, NAP_2, sleep("plan-night", at(17, 43), null, "night")]}
          now={at(18, 30)}
        />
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
