"use client";

import { ArrowLeft, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { parseAmount } from "../lib/entries.ts";
import { fromDatetimeLocal, keepStoredInstant, toDatetimeLocal } from "../lib/time.ts";
import { ActivityGlyph } from "./activity-glyph";
import { t, type MessageKey } from "./i18n.ts";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";
import {
  activeSide,
  createCompletedSleep,
  deleteEntry,
  openBreast,
  openSleep,
  pauseDurationMs,
  saveCustomTimer,
  saveTimed,
  sideTotals,
  startSide,
  startSleep,
  stopBreast,
  stopCustomTimer,
  stopSleep,
  updateCustomEntry,
  updateInstant,
} from "./log.ts";
import { NOTE_MAX_LENGTH, noteCounterLabel } from "./note-counter.ts";
import { useDaybook } from "./store.tsx";
import {
  formatAgo,
  formatClock,
  formatDayStamp,
  formatDuration,
  fromDurationInput,
  toDurationInput,
} from "./time.ts";
import { nextBreastSide } from "./next-side.ts";
import type {
  BreastEntry,
  CustomEntry,
  DaybookEntry,
  DiaperCondition,
  DoseUnit,
  EventIcon,
  Locale,
  SleepEntry,
} from "./types.ts";

type TimerCustom = Extract<CustomEntry, { mode: "timer" }>;
type InstantCustom = Extract<CustomEntry, { mode: "instant" }>;
type InstantEntry = Extract<DaybookEntry, { kind: "medicine" | "diaper" | "health" }>;

const DIAPER_CHOICES: readonly DiaperCondition[] = ["wet", "dirty", "both"];

const DIAPER_KEYS = {
  wet: "diaper.wet",
  dirty: "diaper.dirty",
  both: "diaper.both",
} as const satisfies Record<DiaperCondition, MessageKey>;

const TITLES = {
  sleep: "sleep.title",
  breast: "breast.title",
  medicine: "medicine.title",
  diaper: "diaper.title",
  health: "health.title",
} as const satisfies Record<Exclude<DaybookEntry["kind"], "custom">, MessageKey>;

/** Sky form for an existing entry, and for starting a new sleep or feed. */
export function SkyEditScreen({
  entryId = null,
  kind,
  onClose,
}: {
  entryId?: string | null;
  kind?: "sleep" | "breast";
  onClose: () => void;
}) {
  const { store, now } = useDaybook();
  const locale = store.locale;
  const stored = entryId
    ? store.entries.find((item) => item.id === entryId)
    : undefined;
  const creating = !entryId && (kind === "sleep" || kind === "breast");
  const open = creating ? (kind === "sleep" ? openSleep(store) : openBreast(store)) : null;
  const entry = stored ?? open ?? undefined;

  // The entry can vanish under an open form (removed here, or by a hand-edited log).
  const missing = Boolean(entryId) && !stored;
  useEffect(() => {
    if (missing) onClose();
  }, [missing, onClose]);
  if (missing) return null;
  if (!entry) {
    if (kind === "sleep") return <SleepCreate locale={locale} now={now} onClose={onClose} />;
    if (kind === "breast") return <BreastCreate locale={locale} now={now} onClose={onClose} />;
    return null;
  }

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
          locale={locale}
          now={now}
          onClose={onClose}
        />
      );
    }
    return (
      <CustomInstantEdit
        key={entry.id}
        entry={entry}
        name={eventType.name}
        icon={eventType.icon}
        locale={locale}
        now={now}
        onClose={onClose}
      />
    );
  }
  return (
    <InstantEdit key={entry.id} entry={entry} locale={locale} now={now} onClose={onClose} />
  );
}

function EditFrame({
  tone,
  glyph,
  title,
  subtitle,
  hero,
  running = false,
  dirty,
  problem,
  locale,
  save,
  remove,
  onClose,
  children,
}: {
  tone: string;
  glyph: ReactNode;
  title: string;
  subtitle?: string;
  hero?: string;
  running?: boolean;
  dirty: boolean;
  problem?: string | null;
  locale: Locale;
  save?: () => boolean;
  remove?: () => boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function requestClose() {
    closeLogger({
      confirms: [
        { open: confirmDelete, dismiss: () => setConfirmDelete(false) },
        { open: confirmDiscard, dismiss: () => setConfirmDiscard(false) },
      ],
      dirty,
      askDiscard: () => setConfirmDiscard(true),
      close: onClose,
    });
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save?.()) onClose();
  }

  function saveAndClose() {
    if (!save?.()) {
      setConfirmDiscard(false);
      return;
    }
    onClose();
  }

  function removeEntry() {
    if (!remove) return;
    afterSuccessfulSave(remove(), () => {
      setConfirmDelete(false);
      onClose();
    });
  }

  return (
    <div className="sky-edit" data-testid="sky-edit">
      <header className="sky-ed-top">
        <button
          type="button"
          className="sky-ed-icon-btn"
          aria-label={t(locale, "edit.back")}
          onClick={requestClose}
        >
          <ArrowLeft aria-hidden="true" size={22} />
        </button>
        {remove ? (
          <button
            type="button"
            className="sky-ed-icon-btn"
            aria-label={t(locale, "edit.trash")}
            data-action="trash"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 aria-hidden="true" size={20} />
          </button>
        ) : null}
      </header>

      <form className="sky-ed-body" onSubmit={submit}>
        <div className="sky-ed-hero">
          <span className={`sky-ed-ic ${tone}${running ? " is-running" : ""}`}>{glyph}</span>
          <h1 className="sky-serif">{title}</h1>
          {subtitle ? <p className="sky-muted">{subtitle}</p> : null}
          {hero ? <span className="sky-ed-big sky-serif">{hero}</span> : null}
        </div>
        {children}
        {problem ? (
          <p role="alert" className="sky-ed-problem">
            {problem}
          </p>
        ) : null}
        {save ? (
          <button type="submit" className="sky-btn sky-btn-pri sky-ed-save">
            {t(locale, "timer.save")}
          </button>
        ) : null}
      </form>

      {confirmDiscard ? (
        <Confirm
          name="discard"
          title={t(locale, "discard.title")}
          secondary={t(locale, "discard.discard")}
          primary={t(locale, "discard.save")}
          onSecondary={onClose}
          onPrimary={saveAndClose}
        />
      ) : null}
      {confirmDelete ? (
        <Confirm
          name="delete"
          danger
          title={t(locale, "delete.title")}
          secondary={t(locale, "delete.keep")}
          primary={t(locale, "delete.remove")}
          onSecondary={() => setConfirmDelete(false)}
          onPrimary={removeEntry}
        />
      ) : null}
    </div>
  );
}

function Confirm({
  name,
  title,
  secondary,
  primary,
  danger = false,
  onSecondary,
  onPrimary,
}: {
  name: "discard" | "delete";
  title: string;
  secondary: string;
  primary: string;
  danger?: boolean;
  onSecondary: () => void;
  onPrimary: () => void;
}) {
  const titleId = `sky-edit-${name}-title`;
  // The two outcomes read the same in both dialogs: leave the entry alone, or act on it.
  const secondaryAction = name === "discard" ? "discard-leave" : "delete-keep";
  const primaryAction = name === "discard" ? "discard-save" : "delete-remove";
  const secondaryClass = danger ? "sky-btn sky-btn-pri" : "sky-btn";
  const primaryClass = danger ? "sky-btn" : "sky-btn sky-btn-pri";
  return (
    <>
      <div className="sky-sheet-bg" aria-hidden="true" />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-action={`${name}-confirm`}
        className="sky-sheet sky-ed-confirm"
      >
        <div className="sky-grab" />
        <h2 id={titleId}>{title}</h2>
        <div className="sky-ed-confirm-acts">
          <button
            type="button"
            className={secondaryClass}
            data-action={secondaryAction}
            onClick={onSecondary}
          >
            {secondary}
          </button>
          <button
            type="button"
            className={primaryClass}
            data-action={primaryAction}
            onClick={onPrimary}
          >
            {primary}
          </button>
        </div>
      </div>
    </>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <div className="sky-glass sky-ed-card">{children}</div>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sky-ed-row">
      <span className="sky-ed-label">{label}</span>
      <div className="sky-ed-val">{children}</div>
    </div>
  );
}

function StampRow({
  id,
  label,
  value,
  locale,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  locale: Locale;
  onChange: (value: string) => void;
}) {
  const date = fromDatetimeLocal(value);
  return (
    <label className="sky-ed-row sky-ed-pick" htmlFor={id}>
      <span className="sky-ed-label">{label}</span>
      <span className="sky-ed-val">
        <span className="sky-ed-chip">{date ? formatDayStamp(date, locale) : "—"}</span>
        {date ? <span className="sky-ed-chip">{formatClock(date)}</span> : null}
      </span>
      <input
        id={id}
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function StaticStamp({ label, at, locale }: { label: string; at: string; locale: Locale }) {
  const date = new Date(at);
  return (
    <Row label={label}>
      <span className="sky-ed-chip">{formatDayStamp(date, locale)}</span>
      <span className="sky-ed-chip">{formatClock(date)}</span>
    </Row>
  );
}

function DurationRow({
  id,
  label,
  valueMs,
  locale,
  onChange,
}: {
  id: string;
  label: string;
  valueMs: number;
  locale: Locale;
  onChange: (ms: number) => void;
}) {
  return (
    <label className="sky-ed-row sky-ed-pick" htmlFor={id}>
      <span className="sky-ed-label">{label}</span>
      <span className="sky-ed-val">
        <span className="sky-ed-chip sky-tabular">{formatDuration(valueMs, locale)}</span>
      </span>
      <input
        id={id}
        type="time"
        step="1"
        value={toDurationInput(valueMs)}
        onChange={(event) => {
          const next = fromDurationInput(event.target.value);
          if (next !== null) onChange(next);
        }}
      />
    </label>
  );
}

function NoteRow({
  locale,
  value,
  onChange,
}: {
  locale: Locale;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="sky-ed-note">
      <label htmlFor="sky-edit-note" className="sky-ed-label">
        {t(locale, "card.notes")}
      </label>
      <textarea
        id="sky-edit-note"
        value={value}
        rows={2}
        onChange={(event) => onChange(event.target.value.slice(0, NOTE_MAX_LENGTH))}
      />
      <small>{noteCounterLabel(value.length)}</small>
    </div>
  );
}

function StopButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="sky-btn sky-btn-pri sky-ed-stop" onClick={onClick}>
      <span className="sky-ed-stop-mark" aria-hidden="true" />
      {label}
    </button>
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

function SleepCreate({
  locale,
  now,
  onClose,
}: {
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const nowDate = new Date(now);
  const [showPast, setShowPast] = useState(false);
  const [pastStart, setPastStart] = useState(() => toDatetimeLocal(nowDate));
  const [pastStartBaseline] = useState(pastStart);
  const [pastEnd, setPastEnd] = useState("");
  const [pastError, setPastError] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  function save(): boolean {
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
      const next = createCompletedSleep(state, startedAt, endedAt, nowDate);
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
      dirty={showPast && (pastStart !== pastStartBaseline || pastEnd !== "")}
      problem={problem}
      locale={locale}
      save={showPast ? save : undefined}
      onClose={onClose}
    >
      <button
        type="button"
        className="sky-btn sky-btn-pri sky-ed-stop"
        onClick={() => commit((state) => startSleep(state, nowDate))}
      >
        {t(locale, "timer.start")}
      </button>
      {showPast ? null : (
        <button type="button" className="sky-btn" onClick={() => setShowPast(true)}>
          {t(locale, "sleep.past")}
        </button>
      )}
      {showPast ? (
        <Card>
          <StampRow
            id="past-sleep-start"
            label={t(locale, "card.started")}
            value={pastStart}
            locale={locale}
            onChange={(value) => {
              setPastStart(value);
              setPastError(false);
              setSaveFailed(false);
            }}
          />
          <StampRow
            id="past-sleep-end"
            label={t(locale, "card.ended")}
            value={pastEnd}
            locale={locale}
            onChange={(value) => {
              setPastEnd(value);
              setPastError(false);
              setSaveFailed(false);
            }}
          />
        </Card>
      ) : null}
    </EditFrame>
  );
}

function BreastCreate({
  locale,
  now,
  onClose,
}: {
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit, store } = useDaybook();
  const nowDate = new Date(now);
  const suggested = nextBreastSide(store.entries);
  const primarySide = suggested ?? "left";

  return (
    <EditFrame
      tone="sky-k-breast"
      glyph={<ActivityGlyph kind="breast" size="row" />}
      title={t(locale, "orb.breast")}
      dirty={false}
      locale={locale}
      onClose={onClose}
    >
      <div className="sky-acts">
        <button
          type="button"
          className={primarySide === "left" ? "sky-btn sky-btn-pri" : "sky-btn"}
          onClick={() => commit((state) => startSide(state, "left", nowDate))}
        >
          {t(locale, "breast.sideLeft")}
        </button>
        <button
          type="button"
          className={primarySide === "right" ? "sky-btn sky-btn-pri" : "sky-btn"}
          onClick={() => commit((state) => startSide(state, "right", nowDate))}
        >
          {t(locale, "breast.sideRight")}
        </button>
      </div>
    </EditFrame>
  );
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
  const { commit } = useDaybook();
  const nowDate = new Date(now);
  const form = useInterval(entry);
  const running = entry.endedAt === null;
  const [saveProblem, setSaveProblem] = useState<string | null>(null);

  function save(): boolean {
    const saved = commit((state) =>
      saveTimed(
        state,
        entry.id,
        { note: form.note, startedAt: form.startedAt, endedAt: form.endedAt },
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
      hero={formatDuration(elapsedMs(entry, form.startedAt, form.endedAt, now), locale)}
      running={running}
      dirty={form.dirty}
      problem={saveProblem}
      locale={locale}
      save={save}
      remove={() => commit((state) => deleteEntry(state, entry.id))}
      onClose={onClose}
    >
      {running ? (
        <StopButton
          label={t(locale, "timer.stop")}
          onClick={() => commit((state) => stopSleep(state, entry.id, nowDate))}
        />
      ) : null}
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
  const { commit } = useDaybook();
  const nowDate = new Date(now);
  const [note, setNote] = useState(entry.note);
  const initialStart = toDatetimeLocal(new Date(entry.startedAt));
  const [startedAtLocal, setStartedAtLocal] = useState(initialStart);
  const [pauseEdit, setPauseEdit] = useState<number | null>(null);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const running = activeSide(entry) !== null;
  const totals = sideTotals(entry, nowDate);
  const storedPauseMs = pauseDurationMs(entry, nowDate);
  const pauseMs = pauseEdit ?? storedPauseMs;
  const dirty =
    note !== entry.note || startedAtLocal !== initialStart || pauseMs !== storedPauseMs;
  const subtitle = running
    ? t(locale, "timer.inProgressEllipsis")
    : `${t(locale, "card.started")}: ${formatAgo(now - Date.parse(entry.startedAt), locale)}`;

  function save(): boolean {
    const startedAt = keepStoredInstant(startedAtLocal, entry.startedAt);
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
      hero={formatDuration(totals.left + totals.right, locale)}
      running={running}
      dirty={dirty}
      problem={saveProblem}
      locale={locale}
      save={save}
      remove={() => commit((state) => deleteEntry(state, entry.id))}
      onClose={onClose}
    >
      {running ? (
        <StopButton
          label={t(locale, "action.end")}
          onClick={() => commit((state) => stopBreast(state, entry.id, nowDate))}
        />
      ) : null}
      <Card>
        <Row label={t(locale, "breast.sideLeft")}>
          <span className="sky-tabular">{formatDuration(totals.left, locale)}</span>
        </Row>
        <Row label={t(locale, "breast.sideRight")}>
          <span className="sky-tabular">{formatDuration(totals.right, locale)}</span>
        </Row>
        {running ? null : (
          <DurationRow
            id="breast-pause"
            label={t(locale, "card.pause")}
            valueMs={pauseMs}
            locale={locale}
            onChange={(value) => {
              setPauseEdit(value);
              setSaveProblem(null);
            }}
          />
        )}
        <StampRow
          id="breast-start"
          label={t(locale, "card.started")}
          value={startedAtLocal}
          locale={locale}
          onChange={(value) => {
            setStartedAtLocal(value);
            setSaveProblem(null);
          }}
        />
        {entry.endedAt ? (
          <StaticStamp label={t(locale, "card.ended")} at={entry.endedAt} locale={locale} />
        ) : null}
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

function CustomTimerEdit({
  entry,
  name,
  icon,
  locale,
  now,
  onClose,
}: {
  entry: TimerCustom;
  name: string;
  icon: EventIcon;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const nowDate = new Date(now);
  const form = useInterval(entry);
  const running = entry.endedAt === null;
  const [saveProblem, setSaveProblem] = useState<string | null>(null);

  function save(): boolean {
    const saved = commit((state) =>
      saveCustomTimer(
        state,
        entry.id,
        { note: form.note, startedAt: form.startedAt, endedAt: form.endedAt },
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
      tone="sky-k-custom"
      glyph={<ActivityGlyph kind="custom" icon={icon} size="row" />}
      title={name}
      subtitle={runningSubtitle(locale, entry.endedAt, now)}
      hero={formatDuration(elapsedMs(entry, form.startedAt, form.endedAt, now), locale)}
      running={running}
      dirty={form.dirty}
      problem={saveProblem}
      locale={locale}
      save={save}
      remove={() => commit((state) => deleteEntry(state, entry.id))}
      onClose={onClose}
    >
      {running ? (
        <StopButton
          label={t(locale, "timer.stop")}
          onClick={() => commit((state) => stopCustomTimer(state, entry.id, nowDate))}
        />
      ) : null}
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

function CustomInstantEdit({
  entry,
  name,
  icon,
  locale,
  now,
  onClose,
}: {
  entry: InstantCustom;
  name: string;
  icon: EventIcon;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const initialAt = toDatetimeLocal(new Date(entry.at));
  const [atLocal, setAtLocal] = useState(initialAt);
  const [note, setNote] = useState(entry.note);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const atDate = fromDatetimeLocal(atLocal);

  function save(): boolean {
    const at = keepStoredInstant(atLocal, entry.at);
    const saved = commit((state) => updateCustomEntry(state, entry.id, { at, note }, new Date(now)));
    if (!saved) {
      setSaveProblem(t(locale, "notice.saveFailedRetry"));
      return false;
    }
    return true;
  }

  return (
    <EditFrame
      tone="sky-k-custom"
      glyph={<ActivityGlyph kind="custom" icon={icon} size="row" />}
      title={name}
      subtitle={formatAgo(now - (atDate ? atDate.getTime() : now), locale)}
      dirty={atLocal !== initialAt || note !== entry.note}
      problem={saveProblem}
      locale={locale}
      save={save}
      remove={() => commit((state) => deleteEntry(state, entry.id))}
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

function InstantEdit({
  entry,
  locale,
  now,
  onClose,
}: {
  entry: InstantEntry;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit } = useDaybook();
  const kind = entry.kind;
  const initialAt = toDatetimeLocal(new Date(entry.at));
  const initialName = entry.kind === "medicine" ? entry.name : "";
  const initialAmount = entry.kind === "medicine" ? String(entry.amount) : "";
  const initialUnit: DoseUnit = entry.kind === "medicine" ? entry.unit : "drops";
  const initialTitle = entry.kind === "health" ? entry.title : "";
  const initialCondition = entry.kind === "diaper" ? entry.condition : undefined;
  const [name, setName] = useState(initialName);
  const [amount, setAmount] = useState(initialAmount);
  const [unit, setUnit] = useState<DoseUnit>(initialUnit);
  const [title, setTitle] = useState(initialTitle);
  const [condition, setCondition] = useState<DiaperCondition | undefined>(initialCondition);
  const [atLocal, setAtLocal] = useState(initialAt);
  const [note, setNote] = useState(entry.note);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const dirty =
    name !== initialName ||
    amount !== initialAmount ||
    unit !== initialUnit ||
    title !== initialTitle ||
    condition !== initialCondition ||
    atLocal !== initialAt ||
    note !== entry.note;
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
    const at = keepStoredInstant(atLocal, entry.at);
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
    const saved = commit((state) => updateInstant(state, entry.id, draft, new Date(now)));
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
      remove={() => commit((state) => deleteEntry(state, entry.id))}
      onClose={onClose}
    >
      {kind === "diaper" ? (
        <div className="sky-ed-choices" role="group" aria-label={t(locale, TITLES.diaper)}>
          {DIAPER_CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={condition === choice}
              className="sky-btn"
              onClick={() => edit(setCondition, choice)}
            >
              {t(locale, DIAPER_KEYS[choice])}
            </button>
          ))}
        </div>
      ) : null}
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
                {t(locale, "card.amount")}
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
                  aria-label={t(locale, "card.amount")}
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
