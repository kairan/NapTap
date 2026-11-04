"use client";

import { useEffect } from "react";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { BreastForm } from "./breast-form.tsx";
import { CustomInstantForm } from "./custom-instant-form.tsx";
import { CustomTimerForm } from "./custom-timer-form.tsx";
import { InstantForm } from "./instant-form.tsx";
import { SleepForm } from "./sleep-form.tsx";

/** The edit page for an entry that already exists. Starting one is new-entry-screen.tsx. */
export function EditEntryScreen({
  entryId,
  onClose,
}: {
  entryId: string;
  onClose: () => void;
}) {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const entry = store.entries.find((item) => item.id === entryId);

  // The entry can vanish under an open form (removed here, or by a hand-edited log).
  const missing = !entry;
  useEffect(() => {
    if (missing) onClose();
  }, [missing, onClose]);
  if (!entry) return null;

  // Stopping a timer changes what the form shows, so it starts over from the stored entry.
  if (entry.kind === "sleep") {
    return (
      <SleepForm
        key={`${entry.id}-${entry.endedAt ?? "open"}`}
        entry={entry}
        locale={locale}
        now={now}
        onClose={onClose}
      />
    );
  }
  if (entry.kind === "breast") {
    return (
      <BreastForm
        key={`${entry.id}-${entry.endedAt ?? "open"}`}
        entry={entry}
        locale={locale}
        now={now}
        onClose={onClose}
      />
    );
  }
  if (entry.kind === "custom") {
    const eventType = store.eventTypes.find((type) => type.id === entry.typeId);
    if (!eventType) return null;
    if (entry.mode === "timer") {
      return (
        <CustomTimerForm
          key={`${entry.id}-${entry.endedAt ?? "open"}`}
          entry={entry}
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
      <CustomInstantForm
        key={entry.id}
        typeId={eventType.id}
        entry={entry}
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
    <InstantForm
      key={entry.id}
      kind={entry.kind}
      entry={entry}
      locale={locale}
      now={now}
      onClose={onClose}
    />
  );
}
