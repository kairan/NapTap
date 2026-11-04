"use client";

import { useEffect } from "react";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { CustomInstantForm } from "./custom-instant-form.tsx";
import { InstantForm } from "./instant-form.tsx";
import type { LoggerTarget } from "./logger-target.ts";
import { NewBreastForm } from "./new-breast-form.tsx";
import { NewCustomTimerForm } from "./new-custom-timer-form.tsx";
import { NewSleepForm } from "./new-sleep-form.tsx";

/**
 * The Sky page for starting something new. Instants are the edit form with nothing stored
 * yet. A timer shows its start controls first; once it exists, the page becomes the edit
 * page of that entry and stays there when the timer is stopped.
 */
export function NewEntryScreen({
  target,
  onClose,
}: {
  target: Exclude<LoggerTarget, { kind: "new-type" }>;
  onClose: () => void;
}) {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const eventType =
    target.kind === "custom"
      ? (store.eventTypes.find((type) => type.id === target.typeId) ?? null)
      : null;

  // A type removed under an open form leaves nothing to log.
  const missing = target.kind === "custom" && !eventType;
  useEffect(() => {
    if (missing) onClose();
  }, [missing, onClose]);

  if (target.kind === "sleep") return <NewSleepForm onClose={onClose} />;
  if (target.kind === "breast") return <NewBreastForm onClose={onClose} />;
  if (target.kind === "custom") {
    if (!eventType) return null;
    if (eventType.timed) return <NewCustomTimerForm eventType={eventType} onClose={onClose} />;
    return (
      <CustomInstantForm
        typeId={eventType.id}
        entry={null}
        name={eventType.name}
        icon={eventType.icon}
        color={eventType.color}
        takesAmount={eventType.amount === true}
        locale={locale}
        now={now}
        onClose={onClose}
      />
    );
  }
  return (
    <InstantForm kind={target.kind} entry={null} locale={locale} now={now} onClose={onClose} />
  );
}
