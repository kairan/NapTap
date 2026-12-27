import { useEffect, useId, useRef, useState } from "react";
import { useConfirmFlash } from "@/motion/confirm-pop.tsx";
import type { QuickAction } from "@/naptap/domain/quick-log.ts";
import { newOrEdit, type LoggerRoute } from "@/naptap/logger/logger-route.ts";
import type { DiaperCondition, EventType } from "@/naptap/domain/types.ts";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";

// The panels that open under the orb row.
export type QuickPanel = "sleep" | "breast" | "diaper" | "medicine" | "health" | `custom:${string}`;

type QuickPanelsInput = {
  onQuickLog: (action: QuickAction) => void;
  onOpenLogger: (target: LoggerRoute) => void;
  // Medicine and health open a panel to repeat the last one; with none, the orb logs straight away.
  hasPriorMedicine: boolean;
  hasPriorHealth: boolean;
  // An instant type with an earlier entry opens a panel to repeat it; with none, its form.
  opensForm: (type: EventType) => boolean;
  // A sheet is over the panels: Escape is the sheet's, and leaves the panel under it open.
  covered: boolean;
};

export function useQuickPanels({
  onQuickLog,
  onOpenLogger,
  hasPriorMedicine,
  hasPriorHealth,
  opensForm,
  covered,
}: QuickPanelsInput) {
  const panelIds = {
    sleep: useId(),
    breast: useId(),
    custom: useId(),
    diaper: useId(),
    medicine: useId(),
    health: useId(),
  };
  // One panel under the orb row at a time: opening one closes the others.
  const [openPanel, setOpenPanel] = useState<QuickPanel | null>(null);
  const medicineSubmitting = useRef(false);
  const healthSubmitting = useRef(false);
  const customSubmitting = useRef(false);
  const [confirmKey, flashConfirm] = useConfirmFlash();
  const allowTap = useFlipTap();
  const customTypeId = openPanel?.startsWith("custom:") ? openPanel.slice("custom:".length) : null;

  useEffect(() => {
    if (openPanel === null || covered) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openPanel, covered]);

  function togglePanel(panel: QuickPanel) {
    setOpenPanel((open) => (open === panel ? null : panel));
  }

  // An instant panel's action logs and folds the panel away, as Fralda's buttons do.
  // The confirm burst is only paint: the log is written in this same tap.
  function logFromPanel(action: QuickAction, orb: string) {
    flashConfirm(orb);
    setOpenPanel(null);
    onQuickLog(action);
  }

  // A timer's panel stays open: what it offers next (stop, switch side) is right there.
  function timerFromPanel(action: QuickAction, orb: string) {
    if (!allowTap(orb, action.type === "start-side" ? `start-side-${action.side}` : action.type)) return;
    flashConfirm(orb);
    onQuickLog(action);
  }

  function openLoggerFromPanel(target: LoggerRoute) {
    setOpenPanel(null);
    onOpenLogger(target);
  }

  function logDiaper(condition: DiaperCondition) {
    logFromPanel({ type: "diaper", condition }, "diaper");
  }

  function toggleMedicinePanel() {
    if (!hasPriorMedicine) {
      onQuickLog({ type: "medicine" });
      return;
    }
    if (openPanel !== "medicine") medicineSubmitting.current = false;
    togglePanel("medicine");
  }

  function logMedicineRepeat() {
    if (medicineSubmitting.current) return;
    medicineSubmitting.current = true;
    logFromPanel({ type: "medicine" }, "medicine");
  }

  function toggleHealthPanel() {
    if (!hasPriorHealth) {
      onQuickLog({ type: "health" });
      return;
    }
    if (openPanel !== "health") healthSubmitting.current = false;
    togglePanel("health");
  }

  function logHealthRepeat() {
    if (healthSubmitting.current) return;
    healthSubmitting.current = true;
    logFromPanel({ type: "health" }, "health");
  }

  function toggleCustomPanel(type: EventType) {
    if (opensForm(type)) {
      onOpenLogger(newOrEdit({ kind: "custom", typeId: type.id }));
      return;
    }
    if (customTypeId !== type.id) customSubmitting.current = false;
    togglePanel(`custom:${type.id}`);
  }

  function logCustomRepeat(typeId: string) {
    if (customSubmitting.current) return;
    customSubmitting.current = true;
    logFromPanel({ type: "custom-instant", typeId }, `custom:${typeId}`);
  }

  return {
    panelIds,
    openPanel,
    customTypeId,
    confirmKey,
    flashConfirm,
    togglePanel,
    timerFromPanel,
    openLoggerFromPanel,
    logDiaper,
    toggleMedicinePanel,
    logMedicineRepeat,
    toggleHealthPanel,
    logHealthRepeat,
    toggleCustomPanel,
    logCustomRepeat,
  };
}
