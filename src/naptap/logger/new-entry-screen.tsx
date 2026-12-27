"use client";

import { useState } from "react";
import { useLog } from "@/naptap/storage/store.tsx";
import { CustomInstantForm } from "./custom-instant-form.tsx";
import { GonePage } from "./edit-frame.tsx";
import { InstantForm } from "./instant-form.tsx";
import type { NewEntryTarget } from "./logger-route.ts";
import { NewBreastForm } from "./new-breast-form.tsx";
import { NewCustomTimerForm } from "./new-custom-timer-form.tsx";
import { NewSleepForm } from "./new-sleep-form.tsx";

/**
 * The page for starting something new. Instants are the edit form with nothing stored
 * yet. A timer shows its start controls first; once it exists, the page becomes the edit
 * page of that entry and stays there when the timer is stopped. With one of its kind running
 * already, the page logs another that has ended, and has nothing to start.
 */
export function NewEntryScreen({
  target,
  onClose,
}: {
  target: NewEntryTarget;
  onClose: () => void;
}) {
  const { store, now } = useLog();
  const locale = store.locale;
  const eventType =
    target.kind === "custom"
      ? (store.eventTypes.find((type) => type.id === target.typeId) ?? null)
      : null;

  // A type removed under an open form leaves nothing to log, and the page says so. Types are
  // removed on the event type page, so here it was always another tab.
  const [lastType, setLastType] = useState(eventType);
  if (eventType && eventType !== lastType) setLastType(eventType);

  if (target.kind === "sleep") return <NewSleepForm onClose={onClose} />;
  if (target.kind === "breast") return <NewBreastForm onClose={onClose} />;
  if (target.kind === "custom") {
    if (!eventType) {
      return <GonePage what="type" entry={null} type={lastType} eventTypes={store.eventTypes} locale={locale} onClose={onClose} />;
    }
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
