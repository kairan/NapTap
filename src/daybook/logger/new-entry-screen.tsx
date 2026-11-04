"use client";

import { useEffect, useState } from "react";
import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/daybook/ui/activity-glyph";
import { colorClass } from "@/daybook/ui/event-color.ts";
import { t } from "@/daybook/i18n.ts";
import { nextBreastSide } from "@/daybook/domain/next-side.ts";
import { fromDatetimeLocal, keepStoredInstant, toDatetimeLocal } from "@/lib/time.ts";
import {
  breastTimesProblem,
  createCompletedBreast,
  createCompletedCustomTimer,
  createCompletedSleep,
  openBreast,
  openSleep,
  planBreast,
  startCustomTimer,
  startSide,
  startSleep,
} from "@/daybook/domain/log.ts";
import {
  CustomInstantForm,
  InstantForm,
  EditEntryScreen,
  useMeasureField,
} from "./edit-entry-screen";
import { Card, DurationRow, EditFrame, EndRow, NoteRow, Row, StampRow } from "./form.tsx";
import type { LoggerTarget } from "./logger-target.ts";
import { useDaybook } from "@/daybook/storage/store.tsx";
import type { CustomEntry, EventType, Side } from "@/daybook/domain/types.ts";

type TimerCustom = Extract<CustomEntry, { mode: "timer" }>;

const SIDES: readonly Side[] = ["left", "right"];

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
    <LogButton
      className="sky-btn sky-btn-pri sky-ed-start"
      data-action={action}
      glyph="start"
      onClick={onClick}
    >
      {label}
    </LogButton>
  );
}

function SleepNew({ onClose }: { onClose: () => void }) {
  const { store, now, readNow, commit } = useDaybook();
  const locale = store.locale;
  const startedId = useStartedId(openSleep(store)?.id);
  // A sleep that already happened is typed into the card; Iniciar starts one now. The card opens
  // on the hour before now, and Guardar waits for a change, so a stray tap logs nothing. The
  // defaults are kept as instants: in the hour the clocks repeat, both read the same wall time,
  // and a stamp left alone is saved as the instant it stood for (keepStoredInstant).
  const [initial] = useState(() => {
    const startIso = new Date(now - 60 * 60_000).toISOString();
    const endIso = new Date(now).toISOString();
    return {
      startIso,
      endIso,
      start: toDatetimeLocal(new Date(startIso)),
      end: toDatetimeLocal(new Date(endIso)),
    };
  });
  const [startLocal, setStartLocal] = useState(initial.start);
  const [endLocal, setEndLocal] = useState(initial.end);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const dirty = startLocal !== initial.start || endLocal !== initial.end || note !== "";

  if (startedId) return <EditEntryScreen entryId={startedId} onClose={onClose} />;

  function edit(set: (value: string) => void, value: string) {
    set(value);
    setProblem(null);
  }

  function save(): boolean {
    const nowDate = new Date(readNow ? readNow() : now);
    const start = fromDatetimeLocal(startLocal) && new Date(keepStoredInstant(startLocal, initial.startIso));
    const end = fromDatetimeLocal(endLocal) && new Date(keepStoredInstant(endLocal, initial.endIso));
    if (!start || !end || start > nowDate || end > nowDate) {
      setProblem(t(locale, "form.timeFuture"));
      return false;
    }
    if (end < start) {
      setProblem(t(locale, "form.endBeforeStart"));
      return false;
    }
    const saved = commit((state) =>
      createCompletedSleep(state, start.toISOString(), end.toISOString(), nowDate, note),
    );
    if (!saved) setProblem(t(locale, "notice.saveFailedRetry"));
    return saved;
  }

  return (
    <EditFrame
      tone="sky-k-sleep"
      glyph={<ActivityGlyph kind="sleep" size="row" />}
      title={t(locale, "orb.sleep")}
      dirty={dirty}
      problem={problem}
      locale={locale}
      save={save}
      quietSave
      saveDisabled={!dirty}
      remove={null}
      onClose={onClose}
      actions={
        <StartButton
          label={t(locale, "timer.start")}
          action="start-sleep"
          onClick={() => commit((state) => startSleep(state, new Date(readNow ? readNow() : now)))}
        />
      }
    >
      <Card>
        <StampRow
          id="sleep-start"
          label={t(locale, "card.started")}
          value={startLocal}
          locale={locale}
          onChange={(value) => edit(setStartLocal, value)}
        />
        <StampRow
          id="sleep-end"
          label={t(locale, "card.ended")}
          value={endLocal}
          locale={locale}
          onChange={(value) => edit(setEndLocal, value)}
        />
        <NoteRow locale={locale} value={note} onChange={(value) => edit(setNote, value)} />
      </Card>
    </EditFrame>
  );
}

function BreastNew({ onClose }: { onClose: () => void }) {
  const { store, now, readNow, commit } = useDaybook();
  const locale = store.locale;
  const startedId = useStartedId(openBreast(store)?.id);
  const [leftMs, setLeftMs] = useState(0);
  const [rightMs, setRightMs] = useState(0);
  const [pauseMs, setPauseMs] = useState(0);
  // Until the parent picks a start, the feed ends now: the start follows the lengths.
  const [startLocal, setStartLocal] = useState<string | null>(null);
  const [firstSide, setFirstSide] = useState<Side | null>(null);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  if (startedId) return <EditEntryScreen entryId={startedId} onClose={onClose} />;

  // The side that follows the last feed is the strong choice. The other stays one tap away.
  const primarySide = nextBreastSide(store.entries) ?? "left";
  // With time on both sides, the card asks which came first; it starts on the suggested side.
  const first = firstSide ?? primarySide;
  const lengthMs = leftMs + rightMs + pauseMs;
  const shownStart = startLocal ?? toDatetimeLocal(new Date(now - lengthMs));
  const fed = leftMs + rightMs > 0;
  const dirty = fed || pauseMs > 0 || startLocal !== null || note !== "";

  function edit<T>(set: (value: T) => void, value: T) {
    set(value);
    setProblem(null);
  }

  function startedAtFor(nowMs: number): string | null {
    if (startLocal === null) return new Date(nowMs - lengthMs).toISOString();
    return fromDatetimeLocal(startLocal)?.toISOString() ?? null;
  }

  const draftStart = startedAtFor(now);
  const shownEnd =
    fed && draftStart
      ? planBreast({ startedAt: draftStart, leftMs, rightMs, pauseMs }, [first], null).endedAt
      : null;

  function save(): boolean {
    const nowDate = new Date(readNow ? readNow() : now);
    const startedAt = startedAtFor(nowDate.getTime());
    const times = { startedAt: startedAt ?? "", leftMs, rightMs, pauseMs };
    const refused = breastTimesProblem(times, nowDate);
    if (refused) {
      setProblem(t(locale, refused));
      return false;
    }
    const saved = commit((state) =>
      createCompletedBreast(state, { ...times, note, first }, nowDate),
    );
    if (!saved) setProblem(t(locale, "notice.saveFailedRetry"));
    return saved;
  }

  return (
    <EditFrame
      tone="sky-k-breast"
      glyph={<ActivityGlyph kind="breast" size="row" />}
      title={t(locale, "orb.breast")}
      dirty={dirty}
      problem={problem}
      locale={locale}
      save={save}
      quietSave
      saveDisabled={!fed}
      remove={null}
      onClose={onClose}
      actions={
        <div className="sky-ed-sides">
          {SIDES.map((side) => (
            <LogButton
              key={side}
              className={side === primarySide ? "sky-btn sky-btn-pri" : "sky-btn"}
              data-side={side}
              glyph="start"
              onClick={() =>
                commit((state) => startSide(state, side, new Date(readNow ? readNow() : now)))
              }
            >
              {t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight")}
            </LogButton>
          ))}
        </div>
      }
    >
      <Card>
        <DurationRow
          id="breast-left"
          label={t(locale, "breast.sideLeft")}
          valueMs={leftMs}
          locale={locale}
          onChange={(value) => edit(setLeftMs, value)}
        />
        <DurationRow
          id="breast-right"
          label={t(locale, "breast.sideRight")}
          valueMs={rightMs}
          locale={locale}
          onChange={(value) => edit(setRightMs, value)}
        />
        {leftMs > 0 && rightMs > 0 ? (
          <Row label={t(locale, "breast.firstSide")}>
            <span className="sky-ed-pair" role="group" aria-label={t(locale, "breast.firstSide")}>
              {SIDES.map((side) => (
                <button
                  key={side}
                  type="button"
                  className="sky-ed-chip sky-ed-pick-side"
                  data-first={side}
                  aria-pressed={first === side}
                  onClick={() => edit(setFirstSide, side)}
                >
                  {t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight")}
                </button>
              ))}
            </span>
          </Row>
        ) : null}
        <DurationRow
          id="breast-pause"
          label={t(locale, "card.pause")}
          valueMs={pauseMs}
          locale={locale}
          onChange={(value) => edit(setPauseMs, value)}
        />
        <StampRow
          id="breast-start"
          label={t(locale, "card.started")}
          value={shownStart}
          locale={locale}
          onChange={(value) => edit(setStartLocal, value)}
        />
        {shownEnd ? (
          <EndRow label={t(locale, "card.ended")} at={shownEnd} locale={locale} />
        ) : null}
        <NoteRow locale={locale} value={note} onChange={(value) => edit(setNote, value)} />
      </Card>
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
  const { store, now, readNow, commit } = useDaybook();
  const locale = store.locale;
  const open = store.entries.find(
    (entry): entry is TimerCustom =>
      entry.kind === "custom" &&
      entry.mode === "timer" &&
      entry.typeId === eventType.id &&
      entry.endedAt === null,
  );
  const startedId = useStartedId(open?.id);
  // Like a sleep: one that already happened is typed into the card and saved with Guardar,
  // Iniciar starts one now. The card opens on the hour before now; Guardar waits for a change.
  const [initial] = useState(() => {
    const startIso = new Date(now - 60 * 60_000).toISOString();
    const endIso = new Date(now).toISOString();
    return {
      startIso,
      endIso,
      start: toDatetimeLocal(new Date(startIso)),
      end: toDatetimeLocal(new Date(endIso)),
    };
  });
  const [startLocal, setStartLocal] = useState(initial.start);
  const [endLocal, setEndLocal] = useState(initial.end);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const measure = useMeasureField(null, eventType.id, eventType.amount === true, locale);
  const dirty =
    startLocal !== initial.start || endLocal !== initial.end || note !== "" || measure.dirty;

  if (startedId) return <EditEntryScreen entryId={startedId} onClose={onClose} />;

  function edit(set: (value: string) => void, value: string) {
    set(value);
    setProblem(null);
  }

  function save(): boolean {
    const nowDate = new Date(readNow ? readNow() : now);
    const start = fromDatetimeLocal(startLocal) && new Date(keepStoredInstant(startLocal, initial.startIso));
    const end = fromDatetimeLocal(endLocal) && new Date(keepStoredInstant(endLocal, initial.endIso));
    if (!start || !end || start > nowDate || end > nowDate) {
      setProblem(t(locale, "form.timeFuture"));
      return false;
    }
    // A span of no length is stored but drawn nowhere (Dia and Semana skip it), so it is refused.
    if (end <= start) {
      setProblem(t(locale, "form.endBeforeStart"));
      return false;
    }
    const amount = measure.read();
    if (amount === "refused") {
      setProblem(t(locale, "form.amount"));
      return false;
    }
    const saved = commit((state) =>
      createCompletedCustomTimer(
        state,
        {
          typeId: eventType.id,
          startedAt: start.toISOString(),
          endedAt: end.toISOString(),
          amount,
          note,
        },
        nowDate,
      ),
    );
    if (!saved) setProblem(t(locale, "notice.saveFailedRetry"));
    return saved;
  }

  return (
    <EditFrame
      tone={`sky-k-custom${colorClass(eventType)}`}
      glyph={<ActivityGlyph kind="custom" icon={eventType.icon} size="row" />}
      title={eventType.name}
      dirty={dirty}
      problem={problem}
      locale={locale}
      save={save}
      quietSave
      saveDisabled={!dirty}
      remove={null}
      onClose={onClose}
      actions={
        <StartButton
          label={t(locale, "timer.start")}
          action="start-custom-timer"
          onClick={() =>
            commit((state) =>
              startCustomTimer(state, eventType.id, new Date(readNow ? readNow() : now)),
            )
          }
        />
      }
    >
      <Card>
        <StampRow
          id="custom-timer-start"
          label={t(locale, "card.started")}
          value={startLocal}
          locale={locale}
          onChange={(value) => edit(setStartLocal, value)}
        />
        <StampRow
          id="custom-timer-end"
          label={t(locale, "card.ended")}
          value={endLocal}
          locale={locale}
          onChange={(value) => edit(setEndLocal, value)}
        />
        {measure.row(() => setProblem(null))}
        <NoteRow locale={locale} value={note} onChange={(value) => edit(setNote, value)} />
      </Card>
    </EditFrame>
  );
}
