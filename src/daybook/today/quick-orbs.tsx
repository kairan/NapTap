import { Plus } from "lucide-react";
import { ConfirmPop } from "@/motion/confirm-pop.tsx";
import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/daybook/ui/activity-glyph";
import { colorClass } from "@/daybook/ui/event-color.ts";
import { t } from "@/daybook/i18n.ts";
import type { EventType, Locale } from "@/daybook/domain/types.ts";
import { useSideScroll } from "@/daybook/ui/use-side-scroll.ts";
import type { QuickPanel } from "./use-quick-panels.ts";

export function QuickOrbs({
  locale,
  eventTypes,
  asleep,
  feeding,
  openPanel,
  customTypeId,
  panelIds,
  confirmKey,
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
  return (
    <div className="sky-quick" ref={row}>
      <LogButton
        className="sky-q sky-k-sleep"
        data-testid="sky-orb-sleep"
        running={asleep}
        alive={false}
        aria-expanded={openPanel === "sleep"}
        aria-controls={panelIds.sleep}
        onClick={() => onTogglePanel("sleep")}
      >
        <span className="sky-q-orb">
          <ActivityGlyph kind="sleep" size="row" />
          <ConfirmPop show={confirmKey === "sleep"} />
        </span>
        <span className="sky-q-label">{t(locale, "orb.sleep")}</span>
      </LogButton>
      <LogButton
        type="button"
        className="sky-q sky-k-breast"
        data-testid="sky-orb-breast"
        running={feeding}
        alive={false}
        aria-expanded={openPanel === "breast"}
        aria-controls={panelIds.breast}
        onClick={() => onTogglePanel("breast")}
      >
        <span className="sky-q-orb">
          <ActivityGlyph kind="breast" size="row" />
          <ConfirmPop show={confirmKey === "breast"} />
        </span>
        <span className="sky-q-label">{t(locale, "orb.breast")}</span>
      </LogButton>
      <LogButton
        className="sky-q sky-k-diaper"
        data-testid="sky-orb-diaper"
        aria-expanded={openPanel === "diaper"}
        aria-controls={panelIds.diaper}
        aria-label={t(locale, "diaper.title")}
        onClick={() => onTogglePanel("diaper")}
      >
        <span className="sky-q-orb">
          <ActivityGlyph kind="diaper" size="row" />
          <ConfirmPop show={confirmKey === "diaper"} />
        </span>
        <span className="sky-q-label">{t(locale, "orb.diaper")}</span>
      </LogButton>
      <LogButton
        className="sky-q sky-k-medicine"
        data-testid="sky-orb-medicine"
        aria-expanded={hasPriorMedicine ? openPanel === "medicine" : undefined}
        aria-controls={hasPriorMedicine ? panelIds.medicine : undefined}
        aria-label={t(locale, "orb.medicine")}
        onClick={onMedicine}
      >
        <span className="sky-q-orb">
          <ActivityGlyph kind="medicine" size="row" />
          <ConfirmPop show={confirmKey === "medicine"} />
        </span>
        <span className="sky-q-label">{t(locale, "orb.medicine")}</span>
      </LogButton>
      <LogButton
        className="sky-q sky-k-health"
        data-testid="sky-orb-health"
        aria-expanded={hasPriorHealth ? openPanel === "health" : undefined}
        aria-controls={hasPriorHealth ? panelIds.health : undefined}
        aria-haspopup={hasPriorHealth ? undefined : "dialog"}
        aria-label={t(locale, "orb.health")}
        onClick={onHealth}
      >
        <span className="sky-q-orb">
          <ActivityGlyph kind="health" size="row" />
          <ConfirmPop show={confirmKey === "health"} />
        </span>
        <span className="sky-q-label">{t(locale, "orb.health")}</span>
      </LogButton>
      {eventTypes.map((type) => (
        <LogButton
          key={type.id}
          className={`sky-q sky-k-custom${colorClass(type)}`}
          running={Boolean(type.timed && isTimerRunning(type.id))}
          alive={false}
          aria-haspopup={opensForm(type) ? "dialog" : undefined}
          aria-expanded={opensForm(type) ? undefined : customTypeId === type.id}
          aria-controls={
            !opensForm(type) && customTypeId === type.id ? panelIds.custom : undefined
          }
          onClick={() => onCustom(type)}
        >
          <span className="sky-q-orb">
            <ActivityGlyph kind="custom" icon={type.icon} size="row" />
            <ConfirmPop show={confirmKey === `custom:${type.id}`} />
          </span>
          <span className="sky-q-label">{type.name}</span>
        </LogButton>
      ))}
      <LogButton
        className="sky-q sky-q-form sky-q-new sky-k-custom"
        aria-haspopup="dialog"
        onClick={onNewType}
      >
        <span className="sky-q-orb">
          <Plus aria-hidden="true" size={21} strokeWidth={2} />
        </span>
        <span className="sky-q-label">{t(locale, "sky.newType")}</span>
      </LogButton>
    </div>
  );
}
