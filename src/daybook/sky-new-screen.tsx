"use client";

import { useEffect, useState } from "react";
import { fromDatetimeLocal, toDatetimeLocal } from "../lib/time.ts";
import { ActivityGlyph } from "./activity-glyph";
import { t } from "./i18n.ts";
import { nextBreastSide } from "./next-side.ts";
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
  const [showPast, setShowPast] = useState(false);
  const [initialStart] = useState(() => toDatetimeLocal(new Date(now)));
  const [pastStart, setPastStart] = useState(initialStart);
  const [pastEnd, setPastEnd] = useState("");
  const [pastError, setPastError] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  if (startedId) return <SkyEditScreen entryId={startedId} onClose={onClose} />;

  function savePast(): boolean {
    const startedAt = fromDatetimeLocal(pastStart)?.toISOString();
    const endedAt = fromDatetimeLocal(pastEnd)?.toISOString();
    if (!startedAt || !endedAt) {
      setPastError(true);
      setSaveFailed(false);
      return false;
    }
    // Same state means the times were rejected. A write that does not land is a failed save.
    let rejected = false;
    const saved = commit((state) => {
      const next = createCompletedSleep(state, startedAt, endedAt, new Date(now));
      if (next === state) rejected = true;
      return next;
    });
    if (rejected) {
      setPastError(true);
      setSaveFailed(false);
      return false;
    }
    if (!saved) {
      setSaveFailed(true);
      setPastError(false);
      return false;
    }
    return true;
  }

  function pick(set: (value: string) => void, value: string) {
    set(value);
    setPastError(false);
    setSaveFailed(false);
  }

  const problem = saveFailed
    ? t(locale, "notice.saveFailedRetry")
    : pastError
      ? t(locale, "sleep.pastInvalid")
      : null;

  return (
    <EditFrame
      tone="sky-k-sleep"
      glyph={<ActivityGlyph kind="sleep" size="row" />}
      title={t(locale, "orb.sleep")}
      dirty={showPast && (pastStart !== initialStart || pastEnd !== "")}
      problem={problem}
      locale={locale}
      save={showPast ? savePast : null}
      quietSave
      remove={null}
      onClose={onClose}
      actions={
        <StartButton
          label={t(locale, "timer.start")}
          action="start-sleep"
          onClick={() => commit((state) => startSleep(state, new Date(now)))}
        />
      }
    >
      {showPast ? (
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
      ) : (
        <button type="button" className="sky-btn" onClick={() => setShowPast(true)}>
          {t(locale, "sleep.past")}
        </button>
      )}
    </EditFrame>
  );
}

function BreastNew({ onClose }: { onClose: () => void }) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const startedId = useStartedId(openBreast(store)?.id);

  if (startedId) return <SkyEditScreen entryId={startedId} onClose={onClose} />;

  // The side that follows the last feed is the strong choice. The other stays one tap away.
  const primarySide = nextBreastSide(store.entries) ?? "left";

  return (
    <EditFrame
      tone="sky-k-breast"
      glyph={<ActivityGlyph kind="breast" size="row" />}
      title={t(locale, "orb.breast")}
      dirty={false}
      locale={locale}
      save={null}
      remove={null}
      onClose={onClose}
      actions={
        <div className="sky-ed-sides">
          {SIDES.map((side) => (
            <button
              key={side}
              type="button"
              className={side === primarySide ? "sky-btn sky-btn-pri" : "sky-btn"}
              data-side={side}
              onClick={() => commit((state) => startSide(state, side, new Date(now)))}
            >
              {t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight")}
            </button>
          ))}
        </div>
      }
    />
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
      actions={
        <StartButton
          label={t(locale, "timer.start")}
          action="start-custom-timer"
          onClick={() => commit((state) => startCustomTimer(state, eventType.id, new Date(now)))}
        />
      }
    />
  );
}
