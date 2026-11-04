"use client";

import { useEffect, useState } from "react";
import { LogButton } from "@/motion/log-button.tsx";
import { fromDatetimeLocal, keepStoredInstant, toDatetimeLocal } from "@/lib/time.ts";
import { ActivityGlyph } from "@/daybook/ui/activity-glyph";
import { colorClass } from "@/daybook/ui/event-color.ts";
import { removeEntryQuestion } from "@/daybook/domain/event-title.ts";
import { sideLetter, t, type MessageKey } from "@/daybook/i18n.ts";
import {
  activeSide,
  breastTimesProblem,
  canStartBreastAt,
  continueSide,
  createCustomEntry,
  createInstant,
  deleteEntry,
  openBreast,
  openSleep,
  pauseDurationMs,
  planBreast,
  resumeCustomTimer,
  rewriteBreast,
  resumeSleep,
  saveCustomTimer,
  saveTimed,
  sideTotals,
  stopBreast,
  stopCustomTimer,
  stopSleep,
  updateCustomEntry,
  updateInstant,
} from "@/daybook/domain/log.ts";
import {
  Card,
  DurationRow,
  EditFrame,
  NoteRow,
  ResumeButton,
  Row,
  StampRow,
  StopButton,
} from "./form.tsx";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { AMOUNT_UNITS } from "@/daybook/domain/types.ts";
import { formatAgo, formatDuration, formatLiveDuration } from "@/daybook/domain/time.ts";
import type {
  BreastEntry,
  CustomEntry,
  DaybookEntry,
  DiaperCondition,
  DoseUnit,
  EventColor,
  Measure,
  AmountUnit,
  EventIcon,
  Locale,
  Side,
  SleepEntry,
} from "@/daybook/domain/types.ts";

type TimerCustom = Extract<CustomEntry, { mode: "timer" }>;

/**
 * The amount (Montante) on a custom entry of a type that takes one. Empty means none. A value
 * left as it was is kept exactly as stored; a changed one must be one the store can hold.
 */
export function useMeasureField(
  entry: CustomEntry | null,
  typeId: string,
  takesAmount: boolean,
  locale: Locale,
) {
  const { store } = useDaybook();
  const [initialText] = useState(() => (entry?.amount ? String(entry.amount.value) : ""));
  // A new entry starts in the unit this type was last logged in.
  const [initialUnit] = useState<AmountUnit>(() => {
    if (entry?.amount) return entry.amount.unit;
    for (let i = store.entries.length - 1; i >= 0; i -= 1) {
      const other = store.entries[i];
      if (other?.kind === "custom" && other.typeId === typeId && other.amount) return other.amount.unit;
    }
    return "ml";
  });
  const [text, setText] = useState(initialText);
  const [unit, setUnit] = useState<AmountUnit>(initialUnit);
  const dirty = takesAmount && (text !== initialText || unit !== initialUnit);

  /** What to save: undefined keeps the stored amount, null clears it, "refused" says no. */
  function read(): Measure | null | undefined | "refused" {
    if (!takesAmount || !dirty) return undefined;
    if (!text.trim()) return null;
    const value = parseAmount(text);
    return value === null ? "refused" : { value, unit };
  }

  function row(onEdit: () => void) {
    if (!takesAmount) return null;
    return (
      <div className="sky-ed-row">
        <label className="sky-ed-label" htmlFor="custom-amount">
          {t(locale, "eventType.amount")}
        </label>
        <span className="sky-ed-val">
          <input
            id="custom-amount"
            data-field="custom-amount"
            className="sky-ed-input sky-ed-amount"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              onEdit();
            }}
          />
          <select
            aria-label={t(locale, "eventType.amount")}
            className="sky-ed-unit"
            value={unit}
            onChange={(event) => {
              setUnit(event.target.value as AmountUnit);
              onEdit();
            }}
          >
            {AMOUNT_UNITS.map((choice) => (
              <option key={choice} value={choice}>
                {t(locale, `unit.${choice}` satisfies MessageKey)}
              </option>
            ))}
          </select>
        </span>
      </div>
    );
  }

  return { dirty, read, row };
}
type InstantCustom = Extract<CustomEntry, { mode: "instant" }>;
type InstantEntry = Extract<DaybookEntry, { kind: "medicine" | "diaper" | "health" }>;
export type InstantKind = InstantEntry["kind"];

/** The dose as typed ("0,5" or "0.5"): above 0, up to 10 000, at most two decimals. Null if it is not one. */
function parseAmount(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value <= 0 || value > 10_000) return null;
  return value;
}

/**
 * Why an interval cannot be saved as typed, or null. The log repairs a time it cannot hold
 * (a start or end in the future, an end before the start) by keeping the old one, so the
 * form says no instead of closing as if it had saved. An unchanged time is never refused.
 */
function intervalProblem(
  entry: { startedAt: string; endedAt: string | null },
  startedAt: string,
  endedAt: string | undefined,
  now: number,
): MessageKey | null {
  if (startedAt !== entry.startedAt && Date.parse(startedAt) > now) return "form.timeFuture";
  if (endedAt !== undefined) {
    if (endedAt !== entry.endedAt && Date.parse(endedAt) > now) return "form.timeFuture";
    if (Date.parse(endedAt) < Date.parse(startedAt)) return "form.endBeforeStart";
  }
  return null;
}

const DIAPER_CHOICES: readonly DiaperCondition[] = ["wet", "dirty", "both"];

const DIAPER_KEYS = {
  wet: "diaper.wet",
  dirty: "diaper.dirty",
  both: "diaper.both",
} as const satisfies Record<DiaperCondition, MessageKey>;

const BREAST_SIDES: readonly Side[] = ["left", "right"];

/**
 * While a side runs, each button names its move: stop this side, or switch to the other.
 * On a finished session they take it back up on that side.
 */
function sideLabel(
  locale: Locale,
  side: Side,
  running: Side | null,
  finished: boolean,
): string {
  if (finished) return `(${sideLetter(side, locale)}) ${t(locale, "timer.resume")}`;
  if (running === null) return t(locale, side === "left" ? "breast.sideLeft" : "breast.sideRight");
  const verb = running === side ? t(locale, "timer.stop") : t(locale, "timer.resume");
  return `(${sideLetter(side, locale)}) ${verb}`;
}

const TITLES = {
  sleep: "sleep.title",
  breast: "breast.title",
  medicine: "medicine.title",
  diaper: "diaper.title",
  health: "health.title",
} as const satisfies Record<Exclude<DaybookEntry["kind"], "custom">, MessageKey>;

/** The Sky form for an entry that already exists. Starting one is new-entry-screen.tsx. */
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
      <SleepEdit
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
      <BreastEdit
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
        <CustomTimerEdit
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

function runningSubtitle(locale: Locale, endedAt: string | null, now: number): string {
  if (endedAt === null) return t(locale, "timer.inProgressEllipsis");
  return `${t(locale, "card.ended")}: ${formatAgo(now - Date.parse(endedAt), locale)}`;
}

/** Start, end and note state shared by every timer that is edited as an interval. */
function useInterval(entry: { startedAt: string; endedAt: string | null; note: string }) {
  const initialStart = toDatetimeLocal(new Date(entry.startedAt));
  const initialEnd = entry.endedAt ? toDatetimeLocal(new Date(entry.endedAt)) : "";
  const [note, setNote] = useState(entry.note);
  const [startedAtLocal, setStartedAtLocal] = useState(initialStart);
  const [endedAtLocal, setEndedAtLocal] = useState(initialEnd);
  return {
    note,
    setNote,
    startedAtLocal,
    setStartedAtLocal,
    endedAtLocal,
    setEndedAtLocal,
    dirty:
      note !== entry.note || startedAtLocal !== initialStart || endedAtLocal !== initialEnd,
    startedAt: keepStoredInstant(startedAtLocal, entry.startedAt),
    endedAt: entry.endedAt ? keepStoredInstant(endedAtLocal, entry.endedAt) : undefined,
    reset() {
      setStartedAtLocal(initialStart);
      setEndedAtLocal(initialEnd);
    },
  };
}

function elapsedMs(
  entry: { endedAt: string | null },
  startedAt: string,
  endedAt: string | undefined,
  now: number,
): number {
  const end = entry.endedAt === null ? now : Date.parse(endedAt ?? entry.endedAt);
  return Math.max(0, end - Date.parse(startedAt));
}

// A running timer shows whole minutes, like Início; once it has an end the page shows it exact.
function durationLabel(ms: number, running: boolean, locale: Locale): string {
  return running ? formatLiveDuration(ms) : formatDuration(ms, locale);
}

// The live label belongs to the side that is going now. The other side keeps its real
// time: "0 s" before it starts, and the seconds it already finished with.
function sideDurationLabel(ms: number, active: boolean, locale: Locale): string {
  return active ? formatLiveDuration(ms) : formatDuration(ms, locale);
}

function SleepEdit({
  entry,
  locale,
  now,
  onClose,
}: {
  entry: SleepEntry;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit, store } = useDaybook();
  const nowDate = new Date(now);
  const form = useInterval(entry);
  const running = entry.endedAt === null;
  const [pauseEdit, setPauseEdit] = useState<number | null>(null);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const storedPauseMs = entry.pausedMs ?? 0;
  // The pause is part of the sleep, so it can be no longer than the sleep so far.
  const spanMs = elapsedMs(entry, form.startedAt, form.endedAt, now);
  const pauseMs = Math.min(pauseEdit ?? storedPauseMs, spanMs);

  function save(): boolean {
    const refused = intervalProblem(entry, form.startedAt, form.endedAt, now);
    if (refused) {
      setSaveProblem(t(locale, refused));
      return false;
    }
    const saved = commit((state) =>
      saveTimed(
        state,
        entry.id,
        {
          note: form.note,
          startedAt: form.startedAt,
          endedAt: form.endedAt,
          pauseMs,
        },
        nowDate,
      ),
    );
    if (!saved) {
      setSaveProblem(t(locale, "notice.saveFailedRetry"));
      return false;
    }
    return true;
  }

  function editNote(value: string) {
    form.setNote(value);
    setSaveProblem(null);
  }

  function editStartedAtLocal(value: string) {
    form.setStartedAtLocal(value);
    setSaveProblem(null);
  }

  function editEndedAtLocal(value: string) {
    form.setEndedAtLocal(value);
    setSaveProblem(null);
  }

  return (
    <EditFrame
      tone="sky-k-sleep"
      glyph={<ActivityGlyph kind="sleep" size="row" />}
      title={t(locale, "orb.sleep")}
      subtitle={runningSubtitle(locale, entry.endedAt, now)}
      hero={durationLabel(
        Math.max(0, elapsedMs(entry, form.startedAt, form.endedAt, now) - pauseMs),
        running,
        locale,
      )}
      running={running}
      dirty={form.dirty || pauseMs !== storedPauseMs}
      problem={saveProblem}
      locale={locale}
      save={save}
      remove={() => commit((state) => deleteEntry(state, entry.id))}
      removeTitle={removeEntryQuestion(entry, locale, store.eventTypes)}
      onClose={onClose}
      actions={
        running ? (
          <StopButton
            label={t(locale, "timer.stop")}
            onClick={() => commit((state) => stopSleep(state, entry.id, nowDate))}
          />
        ) : openSleep(store) ? null : (
          <ResumeButton
            label={t(locale, "timer.resume")}
            onClick={() => commit((state) => resumeSleep(state, entry.id, nowDate))}
          />
        )
      }
    >
      <Card>
        <StampRow
          id="sleep-start"
          label={t(locale, "card.started")}
          value={form.startedAtLocal}
          locale={locale}
          onChange={editStartedAtLocal}
        />
        {running ? null : (
          <StampRow
            id="sleep-end"
            label={t(locale, "card.ended")}
            value={form.endedAtLocal}
            locale={locale}
            onChange={editEndedAtLocal}
          />
        )}
        <DurationRow
          id="sleep-pause"
          label={t(locale, "card.pause")}
          valueMs={pauseMs}
          maxMs={spanMs}
          locale={locale}
          onChange={(value) => {
            setPauseEdit(value);
            setSaveProblem(null);
          }}
        />
        <NoteRow locale={locale} value={form.note} onChange={editNote} />
      </Card>
    </EditFrame>
  );
}

function BreastEdit({
  entry,
  locale,
  now,
  onClose,
}: {
  entry: BreastEntry;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit, store, readNow } = useDaybook();
  const nowDate = new Date(now);
  const [note, setNote] = useState(entry.note);
  const initialStart = toDatetimeLocal(new Date(entry.startedAt));
  const [startedAtLocal, setStartedAtLocal] = useState(initialStart);
  const [pauseEdit, setPauseEdit] = useState<number | null>(null);
  const [leftEdit, setLeftEdit] = useState<number | null>(null);
  const [rightEdit, setRightEdit] = useState<number | null>(null);
  // The end as typed, held as the pause that fills the gap. The start and the sides keep that
  // pause so the end follows; editing the pause itself replaces it.
  const [endEditLocal, setEndEditLocal] = useState<string | null>(null);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const side = activeSide(entry);
  const running = side !== null;
  // A finished feed is edited as its times: the start, each side and the pause; the end follows.
  // An open one keeps ticking, so only its start, its pause (once paused) and its note change.
  const finished = entry.endedAt !== null;
  const totals = sideTotals(entry, nowDate);
  const storedPauseMs = pauseDurationMs(entry, nowDate);
  const startedAt = keepStoredInstant(startedAtLocal, entry.startedAt);
  // The open feed ends no later than now: start, the time on the breast, then the pause.
  const maxPauseMs = finished
    ? undefined
    : Math.max(0, now - Date.parse(startedAt) - totals.left - totals.right);
  const leftMs = finished ? (leftEdit ?? totals.left) : totals.left;
  const rightMs = finished ? (rightEdit ?? totals.right) : totals.right;
  // What the end would be if it were not typed: the stored one, or the one the start, the sides
  // and the pause give. The chip shows it, so a typed end is read against it, not the stored one.
  const followedPauseMs =
    maxPauseMs === undefined
      ? (pauseEdit ?? storedPauseMs)
      : Math.min(pauseEdit ?? storedPauseMs, maxPauseMs);
  const followedChanged =
    startedAt !== entry.startedAt ||
    leftMs !== totals.left ||
    rightMs !== totals.right ||
    followedPauseMs !== storedPauseMs;
  const followedEnd =
    finished && followedChanged && !Number.isNaN(Date.parse(startedAt)) && followedPauseMs >= 0
      ? planBreast(
          { startedAt, leftMs, rightMs, pauseMs: followedPauseMs },
          entry.runs.map((run) => run.side),
          { startedAt: entry.startedAt, runs: entry.runs, totals },
        ).endedAt
      : entry.endedAt;
  // A typed end of a finished feed is the pause that makes the feed end there: what the end
  // leaves after the start and the two sides. Before the sides fit, it is negative and refused.
  const typedEnd =
    finished && endEditLocal !== null && followedEnd !== null
      ? keepStoredInstant(endEditLocal, followedEnd)
      : null;
  const typedPauseMs =
    typedEnd !== null ? Date.parse(typedEnd) - Date.parse(startedAt) - leftMs - rightMs : null;
  const pauseMs = typedPauseMs ?? followedPauseMs;
  const timesChanged =
    startedAt !== entry.startedAt ||
    leftMs !== totals.left ||
    rightMs !== totals.right ||
    pauseMs !== storedPauseMs;
  const times = { startedAt, leftMs, rightMs, pauseMs };
  const endLocal =
    endEditLocal ?? (followedEnd ? toDatetimeLocal(new Date(followedEnd)) : "");
  // Said as soon as the end is typed: the pause row can only draw 0 s for a negative pause.
  const endTooEarly = finished && pauseMs < 0;
  const dirty = note !== entry.note || timesChanged;
  const subtitle = running
    ? t(locale, "timer.inProgressEllipsis")
    : `${t(locale, "card.started")}: ${formatAgo(now - Date.parse(entry.startedAt), locale)}`;

  function edit<T>(set: (value: T) => void, value: T) {
    set(value);
    setSaveProblem(null);
  }

  // The start and the sides keep the pause a typed end just set, then the end follows them.
  // A negative pause was refused, so it is not kept. Editing the pause replaces the end.
  function editTime<T>(set: (value: T) => void, value: T) {
    if (typedPauseMs !== null && typedPauseMs >= 0) setPauseEdit(typedPauseMs);
    setEndEditLocal(null);
    edit(set, value);
  }

  function editPause(value: number) {
    setEndEditLocal(null);
    edit(setPauseEdit, value);
  }

  function save(): boolean {
    // The real clock, not the shown second: an end that is past already must not be refused.
    const clock = new Date(readNow ? readNow() : now);
    if (finished && timesChanged) {
      if (endTooEarly) {
        setSaveProblem(t(locale, "form.breastEndEarly"));
        return false;
      }
      const refused = breastTimesProblem(times, clock);
      if (refused) {
        setSaveProblem(t(locale, refused));
        return false;
      }
      const saved = commit((state) => rewriteBreast(state, entry.id, { ...times, note }, clock));
      if (!saved) {
        setSaveProblem(t(locale, "notice.saveFailedRetry"));
        return false;
      }
      return true;
    }
    if (startedAt !== entry.startedAt) {
      if (Date.parse(startedAt) > now) {
        setSaveProblem(t(locale, "form.timeFuture"));
        return false;
      }
      if (!canStartBreastAt(entry, startedAt, nowDate)) {
        setSaveProblem(t(locale, "form.breastStart"));
        return false;
      }
    }
    const saved = commit((state) =>
      saveTimed(
        state,
        entry.id,
        running ? { note, startedAt } : { note, startedAt, pauseMs },
        nowDate,
      ),
    );
    if (!saved) {
      setSaveProblem(t(locale, "notice.saveFailedRetry"));
      return false;
    }
    return true;
  }

  return (
    <EditFrame
      tone="sky-k-breast"
      glyph={<ActivityGlyph kind="breast" size="row" />}
      title={t(locale, "orb.breast")}
      subtitle={subtitle}
      hero={durationLabel(leftMs + rightMs, running, locale)}
      running={running}
      dirty={dirty}
      problem={saveProblem ?? (endTooEarly ? t(locale, "form.breastEndEarly") : null)}
      locale={locale}
      save={save}
      remove={() => commit((state) => deleteEntry(state, entry.id))}
      removeTitle={removeEntryQuestion(entry, locale, store.eventTypes)}
      onClose={onClose}
      actions={
        <>
          {/* Stopping the running side ends the feed, so only a paused feed needs Terminar. */}
          {!running && entry.endedAt === null ? (
            <StopButton
              running={false}
              label={t(locale, "action.end")}
              onClick={() => commit((state) => stopBreast(state, entry.id, nowDate))}
            />
          ) : null}
          {entry.endedAt === null || !openBreast(store) ? (
            <div className="sky-ed-sides" role="group" aria-label={t(locale, "orb.breast")}>
              {BREAST_SIDES.map((choice) => (
                <LogButton
                  key={choice}
                  className={`sky-btn${side === choice ? " is-on" : ""}`}
                  data-side={choice}
                  glyph={running && side === choice ? "stop" : "start"}
                  running={Boolean(running && side === choice)}
                  onClick={() =>
                    commit((state) =>
                      side === choice
                        ? stopBreast(state, entry.id, nowDate)
                        : continueSide(state, entry.id, choice, nowDate),
                    )
                  }
                >
                  {sideLabel(locale, choice, side, entry.endedAt !== null)}
                </LogButton>
              ))}
            </div>
          ) : null}
        </>
      }
    >
      <Card>
        {finished ? (
          <>
            <DurationRow
              id="breast-left"
              label={t(locale, "breast.sideLeft")}
              valueMs={leftMs}
              locale={locale}
              onChange={(value) => editTime(setLeftEdit, value)}
            />
            <DurationRow
              id="breast-right"
              label={t(locale, "breast.sideRight")}
              valueMs={rightMs}
              locale={locale}
              onChange={(value) => editTime(setRightEdit, value)}
            />
          </>
        ) : (
          <>
            <Row label={t(locale, "breast.sideLeft")}>
              <span className="sky-tabular">
                {sideDurationLabel(totals.left, side === "left", locale)}
              </span>
            </Row>
            <Row label={t(locale, "breast.sideRight")}>
              <span className="sky-tabular">
                {sideDurationLabel(totals.right, side === "right", locale)}
              </span>
            </Row>
          </>
        )}
        {running ? null : (
          <DurationRow
            id="breast-pause"
            label={t(locale, "card.pause")}
            valueMs={pauseMs}
            maxMs={maxPauseMs}
            locale={locale}
            onChange={editPause}
          />
        )}
        <StampRow
          id="breast-start"
          label={t(locale, "card.started")}
          value={startedAtLocal}
          locale={locale}
          onChange={(value) => editTime(setStartedAtLocal, value)}
        />
        {finished ? (
          <StampRow
            id="breast-end"
            label={t(locale, "card.ended")}
            value={endLocal}
            locale={locale}
            onChange={(value) => edit(setEndEditLocal, value)}
          />
        ) : null}
        <NoteRow locale={locale} value={note} onChange={(value) => edit(setNote, value)} />
      </Card>
    </EditFrame>
  );
}

function CustomTimerEdit({
  entry,
  name,
  icon,
  color,
  takesAmount = false,
  locale,
  now,
  onClose,
}: {
  entry: TimerCustom;
  name: string;
  icon: EventIcon;
  color?: EventColor;
  takesAmount?: boolean;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit, store } = useDaybook();
  const nowDate = new Date(now);
  const form = useInterval(entry);
  const running = entry.endedAt === null;
  // Retomar runs a timer, which a type with its timer turned off does not do any more.
  const typeTimed = store.eventTypes.some((type) => type.id === entry.typeId && type.timed);
  const otherOpen = store.entries.some(
    (other) =>
      other.kind === "custom" &&
      other.mode === "timer" &&
      other.typeId === entry.typeId &&
      other.endedAt === null,
  );
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const measure = useMeasureField(entry, entry.typeId, takesAmount, locale);

  function save(): boolean {
    const refused = intervalProblem(entry, form.startedAt, form.endedAt, now);
    if (refused) {
      setSaveProblem(t(locale, refused));
      return false;
    }
    const amount = measure.read();
    if (amount === "refused") {
      setSaveProblem(t(locale, "form.amount"));
      return false;
    }
    const saved = commit((state) =>
      saveCustomTimer(
        state,
        entry.id,
        { note: form.note, startedAt: form.startedAt, endedAt: form.endedAt, amount },
        nowDate,
      ),
    );
    if (!saved) {
      setSaveProblem(t(locale, "notice.saveFailedRetry"));
      return false;
    }
    return true;
  }

  return (
    <EditFrame
      tone={`sky-k-custom${colorClass({ color })}`}
      glyph={<ActivityGlyph kind="custom" icon={icon} size="row" />}
      title={name}
      subtitle={runningSubtitle(locale, entry.endedAt, now)}
      hero={durationLabel(
        elapsedMs(entry, form.startedAt, form.endedAt, now),
        entry.endedAt === null,
        locale,
      )}
      running={running}
      dirty={form.dirty || measure.dirty}
      problem={saveProblem}
      locale={locale}
      save={save}
      remove={() => commit((state) => deleteEntry(state, entry.id))}
      removeTitle={removeEntryQuestion(entry, locale, store.eventTypes)}
      onClose={onClose}
      actions={
        running ? (
          <StopButton
            label={t(locale, "timer.stop")}
            onClick={() => commit((state) => stopCustomTimer(state, entry.id, nowDate))}
          />
        ) : otherOpen || !typeTimed ? null : (
          <ResumeButton
            label={t(locale, "timer.resume")}
            onClick={() => commit((state) => resumeCustomTimer(state, entry.id))}
          />
        )
      }
    >
      <Card>
        <StampRow
          id="custom-timer-start"
          label={t(locale, "card.started")}
          value={form.startedAtLocal}
          locale={locale}
          onChange={(value) => {
            form.setStartedAtLocal(value);
            setSaveProblem(null);
          }}
        />
        {running ? null : (
          <StampRow
            id="custom-timer-end"
            label={t(locale, "card.ended")}
            value={form.endedAtLocal}
            locale={locale}
            onChange={(value) => {
              form.setEndedAtLocal(value);
              setSaveProblem(null);
            }}
          />
        )}
        {measure.row(() => setSaveProblem(null))}
        <NoteRow
          locale={locale}
          value={form.note}
          onChange={(value) => {
            form.setNote(value);
            setSaveProblem(null);
          }}
        />
      </Card>
    </EditFrame>
  );
}

/** The form for an instant custom entry: `entry` is null while it is still being created. */
export function CustomInstantForm({
  typeId,
  entry,
  name,
  icon,
  color,
  takesAmount = false,
  locale,
  now,
  onClose,
}: {
  typeId: string;
  entry: InstantCustom | null;
  name: string;
  icon: EventIcon;
  color?: EventColor;
  takesAmount?: boolean;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit, store } = useDaybook();
  const [initialAt] = useState(() => toDatetimeLocal(new Date(entry ? entry.at : now)));
  const [atLocal, setAtLocal] = useState(initialAt);
  const [note, setNote] = useState(entry?.note ?? "");
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const atDate = fromDatetimeLocal(atLocal);
  const measure = useMeasureField(entry, typeId, takesAmount, locale);

  function save(): boolean {
    const nowDate = new Date(now);
    let saved: boolean;
    const at = entry
      ? keepStoredInstant(atLocal, entry.at)
      : (atDate ?? nowDate).toISOString();
    // The log would set a time in the future to now, so the form says no instead.
    if (at !== entry?.at && Date.parse(at) > now) {
      setSaveProblem(t(locale, "form.timeFuture"));
      return false;
    }
    const amount = measure.read();
    if (amount === "refused") {
      setSaveProblem(t(locale, "form.amount"));
      return false;
    }
    if (entry) {
      saved = commit((state) => updateCustomEntry(state, entry.id, { at, amount, note }, nowDate));
    } else {
      saved = commit((state) => createCustomEntry(state, { typeId, at, amount, note }, nowDate));
    }
    if (!saved) {
      setSaveProblem(t(locale, "notice.saveFailedRetry"));
      return false;
    }
    return true;
  }

  return (
    <EditFrame
      tone={`sky-k-custom${colorClass({ color })}`}
      glyph={<ActivityGlyph kind="custom" icon={icon} size="row" />}
      title={name}
      subtitle={formatAgo(now - (atDate ? atDate.getTime() : now), locale)}
      dirty={atLocal !== initialAt || note !== (entry?.note ?? "") || measure.dirty}
      problem={saveProblem}
      locale={locale}
      save={save}
      remove={entry ? () => commit((state) => deleteEntry(state, entry.id)) : null}
      removeTitle={entry ? removeEntryQuestion(entry, locale, store.eventTypes) : undefined}
      onClose={onClose}
    >
      <Card>
        <StampRow
          id="custom-at"
          label={t(locale, "card.time")}
          value={atLocal}
          locale={locale}
          onChange={(value) => {
            setAtLocal(value);
            setSaveProblem(null);
          }}
        />
        {measure.row(() => setSaveProblem(null))}
        <NoteRow
          locale={locale}
          value={note}
          onChange={(value) => {
            setNote(value);
            setSaveProblem(null);
          }}
        />
      </Card>
    </EditFrame>
  );
}

/** The form for medicine, diaper and health: `entry` is null while it is still being created. */
export function InstantForm({
  kind,
  entry,
  locale,
  now,
  onClose,
}: {
  kind: InstantKind;
  entry: InstantEntry | null;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit, store } = useDaybook();
  // A new entry starts at the minute the page opened, and the clock ticking on is not an edit.
  const [initialAt] = useState(() => toDatetimeLocal(new Date(entry ? entry.at : now)));
  const initialName = entry?.kind === "medicine" ? entry.name : "";
  const initialAmount = entry?.kind === "medicine" ? String(entry.amount) : "";
  const initialUnit: DoseUnit = entry?.kind === "medicine" ? entry.unit : "drops";
  const initialTitle = entry?.kind === "health" ? entry.title : "";
  const initialCondition = entry?.kind === "diaper" ? entry.condition : undefined;
  const initialNote = entry?.note ?? "";
  const [name, setName] = useState(initialName);
  const [amount, setAmount] = useState(initialAmount);
  const [unit, setUnit] = useState<DoseUnit>(initialUnit);
  const [title, setTitle] = useState(initialTitle);
  const [condition, setCondition] = useState<DiaperCondition | undefined>(initialCondition);
  const [atLocal, setAtLocal] = useState(initialAt);
  const [note, setNote] = useState(initialNote);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const dirty =
    name !== initialName ||
    amount !== initialAmount ||
    unit !== initialUnit ||
    title !== initialTitle ||
    condition !== initialCondition ||
    atLocal !== initialAt ||
    note !== initialNote;
  const atDate = fromDatetimeLocal(atLocal);

  function edit<T>(set: (value: T) => void, value: T) {
    set(value);
    setProblem(null);
  }

  function missingField(): MessageKey | null {
    if (kind === "medicine") {
      if (!(name.trim() || note.trim())) return "form.medicineName";
      if (parseAmount(amount) === null) return "form.medicineAmount";
      return null;
    }
    if (kind === "diaper") return condition ? null : "form.diaper";
    return title.trim() || note.trim() ? null : "form.healthTitle";
  }

  function save(): boolean {
    const missing = missingField();
    if (missing) {
      setProblem(missing);
      return false;
    }
    const nowDate = new Date(now);
    const at = entry
      ? keepStoredInstant(atLocal, entry.at)
      : (fromDatetimeLocal(atLocal) ?? nowDate).toISOString();
    // The log would set a time in the future to now, so the form says no instead.
    if (at !== entry?.at && Date.parse(at) > now) {
      setProblem("form.timeFuture");
      return false;
    }
    const nameTrim = name.trim();
    const titleTrim = title.trim();
    const noteTrim = note.trim();
    let draft;
    if (kind === "medicine") {
      const dose = parseAmount(amount);
      if (dose === null) {
        setProblem("form.medicineAmount");
        return false;
      }
      draft = {
        kind: "medicine" as const,
        name: nameTrim || noteTrim,
        amount: dose,
        unit,
        at,
        note: nameTrim ? note : "",
      };
    } else if (kind === "diaper") {
      draft = { kind: "diaper" as const, condition, at, note };
    } else {
      draft = {
        kind: "health" as const,
        title: titleTrim || noteTrim,
        at,
        note: titleTrim ? note : "",
      };
    }
    const saved = commit((state) =>
      entry
        ? updateInstant(state, entry.id, draft, nowDate)
        : createInstant(state, draft, nowDate),
    );
    if (!saved) setProblem("notice.saveFailedRetry");
    return saved;
  }

  return (
    <EditFrame
      tone={`sky-k-${kind}`}
      glyph={<ActivityGlyph kind={kind} size="row" />}
      title={t(locale, TITLES[kind])}
      subtitle={formatAgo(now - (atDate ? atDate.getTime() : now), locale)}
      dirty={dirty}
      problem={problem ? t(locale, problem) : null}
      locale={locale}
      save={save}
      remove={entry ? () => commit((state) => deleteEntry(state, entry.id)) : null}
      removeTitle={entry ? removeEntryQuestion(entry, locale, store.eventTypes) : undefined}
      onClose={onClose}
      actions={
        kind === "diaper" ? (
          <div className="sky-ed-choices" role="group" aria-label={t(locale, TITLES.diaper)}>
            {DIAPER_CHOICES.map((choice) => (
              <LogButton
                key={choice}
                aria-pressed={condition === choice}
                className="sky-btn"
                onClick={() => edit(setCondition, choice)}
              >
                {t(locale, DIAPER_KEYS[choice])}
              </LogButton>
            ))}
          </div>
        ) : null
      }
    >
      <Card>
        <StampRow
          id={`${kind}-at`}
          label={t(locale, "card.time")}
          value={atLocal}
          locale={locale}
          onChange={(value) => edit(setAtLocal, value)}
        />
        {kind === "medicine" ? (
          <>
            <div className="sky-ed-row">
              <label className="sky-ed-label" htmlFor="medicine-name">
                {t(locale, "medicine.name")}
              </label>
              <input
                id="medicine-name"
                data-field="medicine-name"
                className="sky-ed-input"
                value={name}
                maxLength={80}
                placeholder={t(locale, "form.nameHint")}
                autoComplete="off"
                onChange={(event) => edit(setName, event.target.value)}
              />
            </div>
            <div className="sky-ed-row">
              <label className="sky-ed-label" htmlFor="medicine-amount">
                {t(locale, "sky.medicine.amount")}
              </label>
              <span className="sky-ed-val">
                <input
                  id="medicine-amount"
                  data-field="medicine-amount"
                  className="sky-ed-input sky-ed-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  value={amount}
                  onChange={(event) => edit(setAmount, event.target.value)}
                />
                <select
                  aria-label={t(locale, "sky.medicine.amount")}
                  className="sky-ed-unit"
                  value={unit}
                  onChange={(event) => edit(setUnit, event.target.value as DoseUnit)}
                >
                  <option value="drops">{t(locale, "unit.drops")}</option>
                  <option value="ml">{t(locale, "unit.ml")}</option>
                </select>
              </span>
            </div>
          </>
        ) : null}
        {kind === "health" ? (
          <div className="sky-ed-row">
            <label className="sky-ed-label" htmlFor="health-title">
              {t(locale, "card.entryTitle")}
            </label>
            <input
              id="health-title"
              data-field="health-title"
              className="sky-ed-input"
              value={title}
              maxLength={80}
              placeholder={t(locale, "form.titleHint")}
              autoComplete="off"
              onChange={(event) => edit(setTitle, event.target.value)}
            />
          </div>
        ) : null}
        <NoteRow locale={locale} value={note} onChange={(value) => edit(setNote, value)} />
      </Card>
    </EditFrame>
  );
}
