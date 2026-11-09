import { Plus } from "lucide-react";
import { ConfirmPop } from "@/motion/confirm-pop.tsx";
import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { t } from "@/naptap/i18n.ts";
import type { EventType, Locale } from "@/naptap/domain/types.ts";
import { useSideScroll } from "@/naptap/ui/use-side-scroll.ts";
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
    <div className="naptap-quick" ref={row}>
      <LogButton
        className="naptap-circle naptap-kind-sleep"
        data-testid="sky-orb-sleep"
        running={asleep}
        alive={false}
        aria-expanded={openPanel === "sleep"}
        aria-controls={panelIds.sleep}
        onClick={() => onTogglePanel("sleep")}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="sleep" size="row" />
          <ConfirmPop show={confirmKey === "sleep"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.sleep")}</span>
      </LogButton>
      <LogButton
        type="button"
        className="naptap-circle naptap-kind-breast"
        data-testid="sky-orb-breast"
        running={feeding}
        alive={false}
        aria-expanded={openPanel === "breast"}
        aria-controls={panelIds.breast}
        onClick={() => onTogglePanel("breast")}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="breast" size="row" />
          <ConfirmPop show={confirmKey === "breast"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.breast")}</span>
      </LogButton>
      <LogButton
        className="naptap-circle naptap-kind-diaper"
        data-testid="sky-orb-diaper"
        aria-expanded={openPanel === "diaper"}
        aria-controls={panelIds.diaper}
        aria-label={t(locale, "diaper.title")}
        onClick={() => onTogglePanel("diaper")}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="diaper" size="row" />
          <ConfirmPop show={confirmKey === "diaper"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.diaper")}</span>
      </LogButton>
      <LogButton
        className="naptap-circle naptap-kind-medicine"
        data-testid="sky-orb-medicine"
        aria-expanded={hasPriorMedicine ? openPanel === "medicine" : undefined}
        aria-controls={hasPriorMedicine ? panelIds.medicine : undefined}
        aria-label={t(locale, "orb.medicine")}
        onClick={onMedicine}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="medicine" size="row" />
          <ConfirmPop show={confirmKey === "medicine"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.medicine")}</span>
      </LogButton>
      <LogButton
        className="naptap-circle naptap-kind-health"
        data-testid="sky-orb-health"
        aria-expanded={hasPriorHealth ? openPanel === "health" : undefined}
        aria-controls={hasPriorHealth ? panelIds.health : undefined}
        aria-haspopup={hasPriorHealth ? undefined : "dialog"}
        aria-label={t(locale, "orb.health")}
        onClick={onHealth}
      >
        <span className="naptap-circle-orb">
          <ActivityGlyph kind="health" size="row" />
          <ConfirmPop show={confirmKey === "health"} />
        </span>
        <span className="naptap-circle-label">{t(locale, "orb.health")}</span>
      </LogButton>
      {eventTypes.map((type) => (
        <LogButton
          key={type.id}
          className={`naptap-circle naptap-kind-custom${colorClass(type)}`}
          running={Boolean(type.timed && isTimerRunning(type.id))}
          alive={false}
          aria-haspopup={opensForm(type) ? "dialog" : undefined}
          aria-expanded={opensForm(type) ? undefined : customTypeId === type.id}
          aria-controls={
            !opensForm(type) && customTypeId === type.id ? panelIds.custom : undefined
          }
          onClick={() => onCustom(type)}
        >
          <span className="naptap-circle-orb">
            <ActivityGlyph kind="custom" icon={type.icon} size="row" />
            <ConfirmPop show={confirmKey === `custom:${type.id}`} />
          </span>
          <span className="naptap-circle-label">{type.name}</span>
        </LogButton>
      ))}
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
