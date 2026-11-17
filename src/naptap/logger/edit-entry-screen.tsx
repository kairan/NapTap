"use client";

import { useCallback, useEffect, useState } from "react";
import { useLog } from "@/naptap/storage/store.tsx";
import { BreastForm } from "./breast-form.tsx";
import { CustomInstantForm } from "./custom-instant-form.tsx";
import { CustomTimerForm } from "./custom-timer-form.tsx";
import { GonePage } from "./edit-frame.tsx";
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
  const { store, now } = useLog();
  const locale = store.locale;
  const entry = store.entries.find((item) => item.id === entryId);
  // The entry as it last stood, for the page that says it was removed.
  const [lastSeen, setLastSeen] = useState(entry);
  if (entry && entry !== lastSeen) setLastSeen(entry);
  // A form that closes the page (Voltar, or a remove it made itself) says so first: the entry it
  // removed is then gone because of this page, and the page slides out empty instead of telling
  // the parent what they just did.
  const [closing, setClosing] = useState(false);
  const close = useCallback(() => {
    setClosing(true);
    onClose();
  }, [onClose]);
  // An id that was never in the log (a stale link) has nothing to say it was removed: the page
  // closes, as before.
  const neverSeen = !entry && !lastSeen;
  useEffect(() => {
    if (neverSeen) onClose();
  }, [neverSeen, onClose]);

  if (!entry) {
    if (closing || !lastSeen) return null;
    return (
      <GonePage
        what="entry"
        entry={lastSeen}
        type={lastSeen.kind === "custom" ? (store.eventTypes.find((type) => type.id === lastSeen.typeId) ?? null) : null}
        eventTypes={store.eventTypes}
        locale={locale}
        onClose={onClose}
      />
    );
  }

  // Stopping a timer changes what the form shows, so it starts over from the stored entry.
  if (entry.kind === "sleep") {
    return (
      <SleepForm
        key={`${entry.id}-${entry.endedAt ?? "open"}`}
        entry={entry}
        locale={locale}
        now={now}
        onClose={close}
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
        onClose={close}
      />
    );
  }
  if (entry.kind === "custom") {
    const eventType = store.eventTypes.find((type) => type.id === entry.typeId);
    if (!eventType) {
      return <GonePage what="type" entry={entry} type={null} eventTypes={store.eventTypes} locale={locale} onClose={onClose} />;
    }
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
          onClose={close}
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
        onClose={close}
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
      onClose={close}
    />
  );
}
