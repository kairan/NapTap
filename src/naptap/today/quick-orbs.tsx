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
    <span className="naptap-tile-bell" data-state={state} aria-hidden="true">
      {state === "due" ? (
        <BellRing size={11} strokeWidth={2.4} />
      ) : (
        <Bell size={10} strokeWidth={2.4} fill="currentColor" />
      )}
    </span>
  );
}

/**
 * An activity's name, and under it when it last happened. The time describes the button instead of
 * naming it, so the name stays what the parent reads and does not change every minute.
 */
function OrbLabel({ name, time, timeId }: { name: string; time?: string; timeId?: string }) {
  return (
    <>
      <span className="naptap-tile-label">{name}</span>
      {time ? (
        <span id={timeId} className="naptap-tile-time naptap-tabular" aria-hidden="true">
          {time}
        </span>
      ) : null}
    </>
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
  times,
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
  /** When each activity last happened (`orbTimes`), by the same keys. */
  times: ReadonlyMap<string, string>;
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
  // `slot` and not the key: a type's id is stored text, and a space in it would split the list.
  const timeId = (slot: string) => `${descId}-time-${slot}`;
  const describedBy = (key: string, slot = key) => {
    const state = stateOf(key);
    const ids = [
      state === "due" ? dueId : state === "armed" ? armedId : null,
      times.has(key) ? timeId(slot) : null,
    ].filter((id) => id !== null);
    return ids.length > 0 ? ids.join(" ") : undefined;
  };
  const hasReminded = (reminded?.size ?? 0) > 0;
  return (
    <div className="naptap-quick" ref={row}>
      {hasReminded ? (
        <>
          <span id={armedId} hidden>
            {t(locale, "reminder.orbActive")}
          </span>
          <span id={dueId} hidden>
            {t(locale, "reminder.orbDue")}
          </span>
        </>
      ) : null}
      <LogButton
        className="naptap-tile naptap-kind-sleep"
        data-testid="sky-orb-sleep"
        data-reminded={stateOf("sleep")}
        running={asleep}
        alive={false}
        aria-expanded={openPanel === "sleep"}
        aria-controls={panelIds.sleep}
        aria-describedby={describedBy("sleep")}
        onClick={() => onTogglePanel("sleep")}
      >
        <span className="naptap-tile-icon">
          <ActivityGlyph kind="sleep" size="row" />
          <ReminderBadge state={stateOf("sleep")} />
          <ConfirmPop show={confirmKey === "sleep"} />
        </span>
        <OrbLabel name={t(locale, "orb.sleep")} time={times.get("sleep")} timeId={timeId("sleep")} />
      </LogButton>
      <LogButton
        type="button"
        className="naptap-tile naptap-kind-breast"
        data-testid="sky-orb-breast"
        data-reminded={stateOf("breast")}
        running={feeding}
        alive={false}
        aria-expanded={openPanel === "breast"}
        aria-controls={panelIds.breast}
        aria-describedby={describedBy("breast")}
        onClick={() => onTogglePanel("breast")}
      >
        <span className="naptap-tile-icon">
          <ActivityGlyph kind="breast" size="row" />
          <ReminderBadge state={stateOf("breast")} />
          <ConfirmPop show={confirmKey === "breast"} />
        </span>
        <OrbLabel name={t(locale, "orb.breast")} time={times.get("breast")} timeId={timeId("breast")} />
      </LogButton>
      <LogButton
        className="naptap-tile naptap-kind-diaper"
        data-testid="sky-orb-diaper"
        data-reminded={stateOf("diaper")}
        aria-expanded={openPanel === "diaper"}
        aria-controls={panelIds.diaper}
        aria-label={t(locale, "diaper.title")}
        aria-describedby={describedBy("diaper")}
        onClick={() => onTogglePanel("diaper")}
      >
        <span className="naptap-tile-icon">
          <ActivityGlyph kind="diaper" size="row" />
          <ReminderBadge state={stateOf("diaper")} />
          <ConfirmPop show={confirmKey === "diaper"} />
        </span>
        <OrbLabel name={t(locale, "orb.diaper")} time={times.get("diaper")} timeId={timeId("diaper")} />
      </LogButton>
      <LogButton
        className="naptap-tile naptap-kind-medicine"
        data-testid="sky-orb-medicine"
        data-reminded={stateOf("medicine")}
        aria-expanded={hasPriorMedicine ? openPanel === "medicine" : undefined}
        aria-controls={hasPriorMedicine ? panelIds.medicine : undefined}
        aria-label={t(locale, "orb.medicine")}
        aria-describedby={describedBy("medicine")}
        onClick={onMedicine}
      >
        <span className="naptap-tile-icon">
          <ActivityGlyph kind="medicine" size="row" />
          <ReminderBadge state={stateOf("medicine")} />
          <ConfirmPop show={confirmKey === "medicine"} />
        </span>
        <OrbLabel name={t(locale, "orb.medicine")} time={times.get("medicine")} timeId={timeId("medicine")} />
      </LogButton>
      <LogButton
        className="naptap-tile naptap-kind-health"
        data-testid="sky-orb-health"
        data-reminded={stateOf("health")}
        aria-expanded={hasPriorHealth ? openPanel === "health" : undefined}
        aria-controls={hasPriorHealth ? panelIds.health : undefined}
        aria-haspopup={hasPriorHealth ? undefined : "dialog"}
        aria-label={t(locale, "orb.health")}
        aria-describedby={describedBy("health")}
        onClick={onHealth}
      >
        <span className="naptap-tile-icon">
          <ActivityGlyph kind="health" size="row" />
          <ReminderBadge state={stateOf("health")} />
          <ConfirmPop show={confirmKey === "health"} />
        </span>
        <OrbLabel name={t(locale, "orb.health")} time={times.get("health")} timeId={timeId("health")} />
      </LogButton>
      {eventTypes.map((type, index) => {
        const key = `type:${type.id}`;
        const slot = `type-${index}`;
        return (
          <LogButton
            key={type.id}
            className={`naptap-tile naptap-kind-custom${colorClass(type)}`}
            data-reminded={stateOf(key)}
            running={Boolean(type.timed && isTimerRunning(type.id))}
            alive={false}
            aria-haspopup={opensForm(type) ? "dialog" : undefined}
            aria-expanded={opensForm(type) ? undefined : customTypeId === type.id}
            aria-controls={
              !opensForm(type) && customTypeId === type.id ? panelIds.custom : undefined
            }
            aria-describedby={describedBy(key, slot)}
            onClick={() => onCustom(type)}
          >
            <span className="naptap-tile-icon">
              <ActivityGlyph kind="custom" icon={type.icon} size="row" />
              <ReminderBadge state={stateOf(key)} />
              <ConfirmPop show={confirmKey === `custom:${type.id}`} />
            </span>
            <OrbLabel name={type.name} time={times.get(key)} timeId={timeId(slot)} />
          </LogButton>
        );
      })}
      <LogButton
        className="naptap-tile naptap-tile-form naptap-tile-new naptap-kind-custom"
        aria-haspopup="dialog"
        onClick={onNewType}
      >
        <span className="naptap-tile-icon">
          <Plus aria-hidden="true" size={21} strokeWidth={2} />
        </span>
        <OrbLabel name={t(locale, "eventType.new")} />
      </LogButton>
    </div>
  );
}
