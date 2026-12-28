"use client";

import { ArrowLeft, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { LogButton } from "@/motion/log-button.tsx";
import { DayViewSwitch } from "@/naptap/day/view-switch";
import { sideLetter, t } from "@/naptap/i18n.ts";
import type { OrbReminderState } from "@/naptap/reminders/reminder-view.ts";
import { SleepKindRow } from "@/naptap/logger/sleep-kind-row.tsx";
import { TodayHeader } from "@/naptap/today/today-header.tsx";
import { orbTimes } from "@/naptap/today/orb-times.ts";
import { QuickOrbs } from "@/naptap/today/quick-orbs.tsx";
import { DiaperConditionIcons } from "@/naptap/ui/diaper-icons.tsx";
import type { DiaperCondition, SleepKind } from "@/naptap/domain/types.ts";
import { ComponentCard, State } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";
import { ageLineLong } from "@/naptap/domain/view.ts";
import { DESIGN_NOW, DESIGN_TYPES, designState } from "./fixtures.ts";

const noop = () => {};

/** A button inside a logger's form, where the secondary glass takes its own darker ground. */
function InForm({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className="naptap-edit naptap-design-fill">
      <div className="naptap-edit-form">
        <div className={className}>{children}</div>
      </div>
    </div>
  );
}

export function ButtonCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="button">
      <State label="Secondary" note=".naptap-button">
        <button type="button" className="naptap-button naptap-design-wide">
          {t(locale, "breast.sideRight")}
        </button>
      </State>
      <State label="Primary" note=".naptap-button-primary: one per panel, dock or sheet">
        <button type="button" className="naptap-button naptap-button-primary naptap-design-wide">
          {t(locale, "action.sleep")}
        </button>
      </State>
      <State label="Start" note='LogButton glyph="start"'>
        <LogButton className="naptap-button naptap-button-primary naptap-design-wide" glyph="start">
          {t(locale, "timer.start")}
        </LogButton>
      </State>
      <State label="Running, primary" note='glyph="stop" running: the stop disc'>
        <LogButton className="naptap-button naptap-button-primary naptap-design-wide" glyph="stop" running>
          {t(locale, "action.woke")}
        </LogButton>
      </State>
      <State label="Running, secondary">
        <LogButton className="naptap-button naptap-design-wide" glyph="stop" running>
          {t(locale, "timer.stop")} {sideLetter("left", locale)}
        </LogButton>
      </State>
      <State label="With a note" note=".naptap-button-copy: the next side">
        <LogButton className="naptap-button naptap-button-primary naptap-design-wide">
          <span className="naptap-button-copy">
            <span>{t(locale, "breast.sideLeft")}</span>
            <small>{t(locale, "breast.next")}</small>
          </span>
        </LogButton>
      </State>
      <State label="Disabled, primary" note="A Guardar that waits for a name">
        <button type="button" className="naptap-button naptap-button-primary naptap-design-wide" disabled>
          {t(locale, "timer.save")}
        </button>
      </State>
      <State label="Secondary in a form" note="Darker ground on dawn, day and dusk">
        <InForm className="naptap-edit-dock">
          <button type="button" className="naptap-button">
            {t(locale, "action.end")}
          </button>
        </InForm>
      </State>
      <State label="Form link" note=".naptap-form-link: Mais detalhes">
        <button type="button" className="naptap-form-link">
          {t(locale, "action.fullForm")}
        </button>
      </State>
    </ComponentCard>
  );
}

export function ChoiceCard() {
  const { locale } = useDesign();
  const [kind, setKind] = useState<SleepKind>("nap");
  return (
    <ComponentCard id="choice">
      <State label="One picked" note="Live: tap the other">
        <div className="naptap-glass naptap-edit-card naptap-design-fill">
          <SleepKindRow value={kind} locale={locale} onChange={setKind} />
        </div>
      </State>
      <State label="Other picked">
        <div className="naptap-glass naptap-edit-card naptap-design-fill">
          <SleepKindRow value="night" locale={locale} onChange={noop} />
        </div>
      </State>
    </ComponentCard>
  );
}

export function SideCard() {
  const { locale } = useDesign();
  const [condition, setCondition] = useState<DiaperCondition>("wet");
  return (
    <ComponentCard id="side">
      <State label="Side idle and running" note=".is-on with the stop disc; the other side starts">
        <InForm className="naptap-edit-dock">
          <div className="naptap-edit-sides">
            <LogButton className="naptap-button is-on" glyph="stop" running>
              {sideLetter("left", locale)}
            </LogButton>
            <LogButton className="naptap-button" glyph="start">
              {sideLetter("right", locale)}
            </LogButton>
          </div>
        </InForm>
      </State>
      <State label="Choice pressed" note="aria-pressed, live">
        <InForm className="naptap-edit-dock">
          <div className="naptap-edit-choices">
            {(["wet", "dirty", "both"] as const).map((choice) => (
              <LogButton
                key={choice}
                className="naptap-button"
                aria-pressed={condition === choice}
                onClick={() => setCondition(choice)}
              >
                <DiaperConditionIcons condition={choice} />
                {t(locale, `diaper.${choice}`)}
              </LogButton>
            ))}
          </div>
        </InForm>
      </State>
    </ComponentCard>
  );
}

export function IconButtonCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="icon-button">
      <State label="Back and trash" note=".naptap-edit-icon-btn">
        <div className="naptap-design-row">
          <button type="button" className="naptap-edit-icon-btn" aria-label={t(locale, "edit.back")}>
            <ArrowLeft aria-hidden="true" size={20} />
          </button>
          <button type="button" className="naptap-edit-icon-btn" aria-label={t(locale, "edit.trash")}>
            <Trash2 aria-hidden="true" size={20} />
          </button>
        </div>
      </State>
      <State label="View switch" note=".naptap-view-btn">
        <DayViewSwitch locale={locale} view="day" onView={noop} />
      </State>
      <State label="Avatar" note="In Hoje's header">
        <div className="naptap-design-fill">
          <TodayHeader locale={locale} name="Isaac" ageLine={ageLineLong({ name: "Isaac", birthDate: "2026-04-22" }, DESIGN_NOW, locale)} initial="I" onAvatar={noop} />
        </div>
      </State>
    </ComponentCard>
  );
}

const PANEL_IDS = {
  sleep: "design-panel-sleep",
  breast: "design-panel-breast",
  diaper: "design-panel-diaper",
  medicine: "design-panel-medicine",
  health: "design-panel-health",
  custom: "design-panel-custom",
};

function Orbs({
  asleep = false,
  feeding = false,
  open = null,
  confirmKey = null,
  running = [],
  reminded,
  empty = false,
}: {
  asleep?: boolean;
  feeding?: boolean;
  open?: "sleep" | "breast" | "diaper" | null;
  confirmKey?: string | null;
  running?: string[];
  empty?: boolean;
  reminded?: ReadonlyMap<string, OrbReminderState>;
}) {
  const { locale } = useDesign();
  const entries = [
    ...designState(empty ? "empty" : "idle").entries,
    ...(asleep ? designState("sleeping").entries : []),
    ...(feeding ? designState("feeding").entries : []),
    ...(running.length > 0 ? designState("timer").entries : []),
  ];
  return (
    <div className="naptap-design-fill">
      <QuickOrbs
        locale={locale}
        eventTypes={DESIGN_TYPES}
        asleep={asleep}
        feeding={feeding}
        openPanel={open}
        customTypeId={null}
        panelIds={PANEL_IDS}
        confirmKey={confirmKey}
        times={orbTimes(entries, DESIGN_NOW, locale)}
        reminded={reminded}
        hasPriorMedicine
        hasPriorHealth
        isTimerRunning={(typeId) => running.includes(typeId)}
        opensForm={() => false}
        onTogglePanel={noop}
        onMedicine={noop}
        onHealth={noop}
        onCustom={noop}
        onNewType={noop}
      />
    </div>
  );
}

const REMINDED_DEMO: ReadonlyMap<string, OrbReminderState> = new Map([
  ["sleep", "due"],
  ["medicine", "armed"],
  ["type:design-bath", "armed"],
]);

export function OrbCard() {
  return (
    <ComponentCard id="orb" wide>
      <State label="Idle" note="When each last happened, under its name; Passeio was never logged">
        <Orbs />
      </State>
      <State label="Nothing logged" note="Names alone">
        <Orbs empty />
      </State>
      <State label="Sleep running" note="data-running: the ring breathes">
        <Orbs asleep />
      </State>
      <State label="Feed and a custom timer running">
        <Orbs feeding running={["design-walk"]} />
      </State>
      <State label="Panel open" note="aria-expanded on Fralda">
        <Orbs open="diaper" />
      </State>
      <State label="Just logged" note="The silent check burst (ConfirmPop) for 420 ms">
        <Orbs confirmKey="diaper" />
      </State>
      <State label="With active reminders" note="Due (red ringing bell on Sono) and armed (still bell on Remédio)">
        <Orbs reminded={REMINDED_DEMO} />
      </State>
    </ComponentCard>
  );
}
