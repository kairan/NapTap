import { Bell, BellRing, Plus } from "lucide-react";
import { useId } from "react";
import { ConfirmPop } from "@/motion/confirm-pop.tsx";
import { LogButton } from "@/motion/log-button.tsx";
import type { OrbReminderState } from "@/naptap/reminders/reminder-view.ts";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { t } from "@/naptap/i18n.ts";
import type { EventType, Locale } from "@/naptap/domain/types.ts";
import { useSideScroll } from "@/naptap/ui/use-side-scroll.ts";
import type { QuickPanel } from "./use-quick-panels.ts";

function ReminderBadge({ state }: { state: OrbReminderState | undefined }) {
  if (!state) return null;
  return (
    <span className="naptap-circle-bell" data-state={state} aria-hidden="true">
      {state === "due" ? (
        <BellRing size={11} strokeWidth={2.4} />
      ) : (
        <Bell size={10} strokeWidth={2.4} fill="currentColor" />
      )}
    </span>
  );
}

export function QuickOrbs({
  locale,
  eventTypes,
  asleep,
  feeding,
  openPanel,
  customTypeId,
  panelIds,
  confirmKey,
  reminded,
  hasPriorMedicine,
  hasPriorHealth,
  isTimerRunning,
  opensForm,
  onTogglePanel,
  onMedicine,
  onHealth,
  onCustom,
  onNewType,
}: {
  locale: Locale;
  eventTypes: EventType[];
  asleep: boolean;
  feeding: boolean;
  openPanel: QuickPanel | null;
  // The custom type whose panel is open.
  customTypeId: string | null;
  panelIds: {
    sleep: string;
    breast: string;
    diaper: string;
    medicine: string;
    health: string;
    custom: string;
  };
  confirmKey: string | null;
  /** Target keys (`sleep`, `medicine`, `type:<id>`) that will notify on this phone, and whether due. */
  reminded?: ReadonlyMap<string, OrbReminderState>;
  hasPriorMedicine: boolean;
  hasPriorHealth: boolean;
  isTimerRunning: (typeId: string) => boolean;
  opensForm: (type: EventType) => boolean;
  onTogglePanel: (panel: QuickPanel) => void;
  onMedicine: () => void;
  onHealth: () => void;
  onCustom: (type: EventType) => void;
  onNewType: () => void;
}) {
  const row = useSideScroll(eventTypes.length);
  const descId = useId();
  const armedId = `${descId}-armed`;
  const dueId = `${descId}-due`;
  const stateOf = (key: string) => reminded?.get(key);
  const describedBy = (key: string) => {
    const state = stateOf(key);
    return state === "due" ? dueId : state === "armed" ? armedId : undefined;
  };
  const hasReminded = (reminded?.size ?? 0) > 0;
  return (
    <div className="naptap-quick" ref={row}>
      {hasReminded ? (
        <>
          <span id={armedId} className="sr-only">
            {t(locale, "reminder.orbActive")}
          </span>
          <span id={dueId} className="sr-only">
            {t(locale, "reminder.orbDue")}
          </span>
        </>
      ) : null}
      <LogButton
        className="naptap-circle naptap-kind-sleep"
        data-testid="sky-orb-sleep"
        data-reminded={stateOf("sleep")}
        running={asleep}
        alive={false}
        aria-expanded={openPanel === "sleep"}
        aria-controls={panelIds.sleep}
        aria-describedby={describedBy("sleep")}
        onClick={() => onTogglePanel("sleep")}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="sleep" size="row" />
          <ReminderBadge state={stateOf("sleep")} />
          <ConfirmPop show={confirmKey === "sleep"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.sleep")}</span>
      </LogButton>
      <LogButton
        type="button"
        className="naptap-circle naptap-kind-breast"
        data-testid="sky-orb-breast"
        data-reminded={stateOf("breast")}
        running={feeding}
        alive={false}
        aria-expanded={openPanel === "breast"}
        aria-controls={panelIds.breast}
        aria-describedby={describedBy("breast")}
        onClick={() => onTogglePanel("breast")}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="breast" size="row" />
          <ReminderBadge state={stateOf("breast")} />
          <ConfirmPop show={confirmKey === "breast"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.breast")}</span>
      </LogButton>
      <LogButton
        className="naptap-circle naptap-kind-diaper"
        data-testid="sky-orb-diaper"
        data-reminded={stateOf("diaper")}
        aria-expanded={openPanel === "diaper"}
        aria-controls={panelIds.diaper}
        aria-label={t(locale, "diaper.title")}
        aria-describedby={describedBy("diaper")}
        onClick={() => onTogglePanel("diaper")}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="diaper" size="row" />
          <ReminderBadge state={stateOf("diaper")} />
          <ConfirmPop show={confirmKey === "diaper"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.diaper")}</span>
      </LogButton>
      <LogButton
        className="naptap-circle naptap-kind-medicine"
        data-testid="sky-orb-medicine"
        data-reminded={stateOf("medicine")}
        aria-expanded={hasPriorMedicine ? openPanel === "medicine" : undefined}
        aria-controls={hasPriorMedicine ? panelIds.medicine : undefined}
        aria-label={t(locale, "orb.medicine")}
        aria-describedby={describedBy("medicine")}
        onClick={onMedicine}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="medicine" size="row" />
          <ReminderBadge state={stateOf("medicine")} />
          <ConfirmPop show={confirmKey === "medicine"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.medicine")}</span>
      </LogButton>
      <LogButton
        className="naptap-circle naptap-kind-health"
        data-testid="sky-orb-health"
        data-reminded={stateOf("health")}
        aria-expanded={hasPriorHealth ? openPanel === "health" : undefined}
        aria-controls={hasPriorHealth ? panelIds.health : undefined}
        aria-haspopup={hasPriorHealth ? undefined : "dialog"}
        aria-label={t(locale, "orb.health")}
        aria-describedby={describedBy("health")}
        onClick={onHealth}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="health" size="row" />
          <ReminderBadge state={stateOf("health")} />
          <ConfirmPop show={confirmKey === "health"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.health")}</span>
      </LogButton>
      {eventTypes.map((type) => {
        const key = `type:${type.id}`;
        return (
          <LogButton
            key={type.id}
            className={`naptap-circle naptap-kind-custom${colorClass(type)}`}
            data-reminded={stateOf(key)}
            running={Boolean(type.timed && isTimerRunning(type.id))}
            alive={false}
            aria-haspopup={opensForm(type) ? "dialog" : undefined}
            aria-expanded={opensForm(type) ? undefined : customTypeId === type.id}
            aria-controls={
              !opensForm(type) && customTypeId === type.id ? panelIds.custom : undefined
            }
            aria-describedby={describedBy(key)}
            onClick={() => onCustom(type)}
          >
            <span className="naptap-circle-orb">
              <ActivityGlyph kind="custom" icon={type.icon} size="row" />
              <ReminderBadge state={stateOf(key)} />
              <ConfirmPop show={confirmKey === `custom:${type.id}`} />
            </span>
            <span className="naptap-circle-label">{type.name}</span>
          </LogButton>
        );
      })}
      <LogButton
        className="naptap-circle naptap-circle-form naptap-circle-new naptap-kind-custom"
        aria-haspopup="dialog"
        onClick={onNewType}
      >
        <span className="naptap-circle-orb">
          <Plus aria-hidden="true" size={21} strokeWidth={2} />
        </span>
        <span className="naptap-circle-label">{t(locale, "eventType.new")}</span>
      </LogButton>
    </div>
  );
}
