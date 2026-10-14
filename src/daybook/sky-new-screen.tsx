"use client";

import { useEffect, useState } from "react";
import { fromDatetimeLocal, toDatetimeLocal } from "../lib/time.ts";
import { ActivityGlyph } from "./activity-glyph";
import { t } from "./i18n.ts";
import {
  createCompletedSleep,
  openBreast,
  openSleep,
  startCustomTimer,
  startSide,
  startSleep,
} from "./log.ts";
import {
  CustomInstantForm,
  InstantForm,
  SkyEditScreen,
} from "./sky-edit-screen";
import { Card, EditFrame, StampRow } from "./sky-form.tsx";
import type { LoggerTarget } from "./sky-logger.ts";
import { useDaybook } from "./store.tsx";
import type { CustomEntry, EventType, Side } from "./types.ts";

type TimerCustom = Extract<CustomEntry, { mode: "timer" }>;

const SIDES: readonly Side[] = ["left", "right"];

/**
 * The Sky page for starting something new. Instants are the edit form with nothing stored
 * yet. A timer shows its start controls first; once it exists, the page becomes the edit
 * page of that entry and stays there when the timer is stopped.
 */
export function SkyNewScreen({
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

  if (target.kind === "sleep") return <SleepNew onClose={onClose} />;
  if (target.kind === "breast") return <BreastNew onClose={onClose} />;
  if (target.kind === "custom") {
    if (!eventType) return null;
    if (eventType.timed) return <CustomTimerNew eventType={eventType} onClose={onClose} />;
    return (
      <CustomInstantForm
        typeId={eventType.id}
        entry={null}
        name={eventType.name}
        icon={eventType.icon}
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

/** Holds the id of the timer this page started, so stopping it does not drop the page. */
function useStartedId(openId: string | undefined): string | null {
  const [heldId, setHeldId] = useState<string | null>(openId ?? null);
  if (openId && heldId !== openId) setHeldId(openId);
  return heldId;
}

function StartButton({
  label,
  action,
  onClick,
}: {
  label: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="sky-btn sky-btn-pri sky-ed-start"
      data-action={action}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function SleepNew({ onClose }: { onClose: () => void }) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const startedId = useStartedId(openSleep(store)?.id);
  const [initialStart] = useState(() => toDatetimeLocal(new Date(now)));
  const [pastStart, setPastStart] = useState(initialStart);
  const [pastEnd, setPastEnd] = useState("");
  const [pastError, setPastError] = useState(false);

  if (startedId) return <SkyEditScreen entryId={startedId} onClose={onClose} />;

  function savePast(): boolean {
    const startedAt = fromDatetimeLocal(pastStart)?.toISOString();
    const endedAt = fromDatetimeLocal(pastEnd)?.toISOString();
    const saved =
      !!startedAt &&
      !!endedAt &&
      commit((state) => createCompletedSleep(state, startedAt, endedAt, new Date(now)));
    if (!saved) setPastError(true);
    return saved;
  }

  function pick(set: (value: string) => void, value: string) {
    set(value);
    setPastError(false);
  }

  return (
    <EditFrame
      tone="sky-k-sleep"
      glyph={<ActivityGlyph kind="sleep" size="row" />}
      title={t(locale, "sleep.title")}
      dirty={pastStart !== initialStart || pastEnd !== ""}
      problem={pastError ? t(locale, "sleep.pastInvalid") : null}
      locale={locale}
      save={savePast}
      quietSave
      remove={null}
      onClose={onClose}
    >
      <StartButton
        label={t(locale, "timer.start")}
        action="start-sleep"
        onClick={() => commit((state) => startSleep(state, new Date(now)))}
      />
      <Card>
        <StampRow
          id="past-sleep-start"
          label={t(locale, "card.started")}
          value={pastStart}
          locale={locale}
          onChange={(value) => pick(setPastStart, value)}
        />
        <StampRow
          id="past-sleep-end"
          label={t(locale, "card.ended")}
          value={pastEnd}
          locale={locale}
          onChange={(value) => pick(setPastEnd, value)}
        />
      </Card>
    </EditFrame>
  );
}

function BreastNew({ onClose }: { onClose: () => void }) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const startedId = useStartedId(openBreast(store)?.id);

  if (startedId) return <SkyEditScreen entryId={startedId} onClose={onClose} />;

  return (
    <EditFrame
      tone="sky-k-breast"
      glyph={<ActivityGlyph kind="breast" size="row" />}
      title={t(locale, "breast.title")}
      dirty={false}
      locale={locale}
      save={null}
      remove={null}
      onClose={onClose}
    >
      <div className="sky-ed-sides">
        {SIDES.map((side) => (
          <button
            key={side}
            type="button"
            className="sky-btn sky-btn-pri"
            data-side={side}
            onClick={() => commit((state) => startSide(state, side, new Date(now)))}
          >
            {t(locale, side === "left" ? "breast.idleLeft" : "breast.idleRight")}
          </button>
        ))}
      </div>
    </EditFrame>
  );
}

function CustomTimerNew({
  eventType,
  onClose,
}: {
  eventType: EventType;
  onClose: () => void;
}) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const open = store.entries.find(
    (entry): entry is TimerCustom =>
      entry.kind === "custom" &&
      entry.mode === "timer" &&
      entry.typeId === eventType.id &&
      entry.endedAt === null,
  );
  const startedId = useStartedId(open?.id);

  if (startedId) return <SkyEditScreen entryId={startedId} onClose={onClose} />;

  return (
    <EditFrame
      tone="sky-k-custom"
      glyph={<ActivityGlyph kind="custom" icon={eventType.icon} size="row" />}
      title={eventType.name}
      dirty={false}
      locale={locale}
      save={null}
      remove={null}
      onClose={onClose}
    >
      <StartButton
        label={t(locale, "timer.start")}
        action="start-custom-timer"
        onClick={() => commit((state) => startCustomTimer(state, eventType.id, new Date(now)))}
      />
    </EditFrame>
  );
}
