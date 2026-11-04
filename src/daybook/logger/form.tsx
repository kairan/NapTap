"use client";

import { ArrowLeft, Check, Trash2 } from "lucide-react";
import { LogButton } from "@/motion/log-button.tsx";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { fromDatetimeLocal } from "@/lib/time.ts";
import { t } from "@/daybook/i18n.ts";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";
import { Drum, useDrum, Wheel, WheelSep, pad2 } from "./drum.tsx";
import { NOTE_MAX_LENGTH, noteCounterLabel } from "@/daybook/domain/note-counter.ts";
import { useModalFocus } from "@/daybook/ui/use-modal-focus.ts";
import {
  formatClock,
  formatDayStamp,
  formatExactDuration,
  secondsUnit,
} from "@/daybook/domain/time.ts";
import type { Locale } from "@/daybook/domain/types.ts";

/**
 * The Sky page around a form for one entry: the page frame, its rows and its confirms.
 * Editing an entry (edit-entry-screen.tsx) and starting one (new-entry-screen.tsx) share it.
 */

export function EditFrame({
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
  quietSave = false,
  saveDisabled = false,
  remove,
  removeTitle,
  confirmRemoveOther,
  onClose,
  actions,
  after,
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
  /** Null for a page with nothing to save yet, such as a timer that has not started. */
  save: (() => boolean) | null;
  /** The quieter Guardar of a page whose strongest action is somewhere else (Iniciar). */
  quietSave?: boolean;
  /** A page whose Guardar waits for something, such as a name. */
  saveDisabled?: boolean;
  /** Null while the entry does not exist yet: there is nothing to remove. */
  remove: (() => boolean) | null;
  /** The remove question naming the entry, such as "Remover a amamentação das 16:03?". */
  removeTitle?: string;
  /**
   * A remove question about something other than the entry, such as one of the event types
   * listed on the page. Back dismisses it first, like the others.
   */
  confirmRemoveOther?: { title: string; onKeep: () => void; onRemove: () => void } | null;
  onClose: () => void;
  /**
   * The page's main actions (Iniciar, Parar, a side, a diaper condition). They dock at the
   * bottom with Guardar, where one thumb reaches them. Voltar stays in the header.
   */
  actions?: ReactNode;
  /** Below the form in the scroll, for what belongs to the page but not to the form. */
  after?: ReactNode;
  children?: ReactNode;
}) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function requestClose() {
    closeLogger({
      confirms: [
        {
          open: !!confirmRemoveOther,
          dismiss: () => confirmRemoveOther?.onKeep(),
        },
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
          data-action="back"
          onClick={requestClose}
        >
          <ArrowLeft aria-hidden="true" size={20} />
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

      <form className="sky-ed-form" onSubmit={submit}>
        <div className={`sky-ed-body${children || after ? "" : " is-bare"}`}>
          <div className="sky-ed-hero">
            <span className={`sky-ed-ic ${tone}${running ? " is-running" : ""}`}>{glyph}</span>
            <h1 className="sky-serif">{title}</h1>
            {subtitle ? <p className="sky-muted">{subtitle}</p> : null}
            {hero ? <span className="sky-ed-big sky-serif">{hero}</span> : null}
          </div>
          {children}
          {after}
        </div>

        {problem || actions || save ? (
          <div className="sky-ed-dock">
            {problem ? (
              <p role="alert" className="sky-ed-problem">
                {problem}
              </p>
            ) : null}
            {actions}
            {save ? (
              <button
                type="submit"
                className={`sky-btn${quietSave ? "" : " sky-btn-pri"} sky-ed-save`}
                disabled={saveDisabled}
              >
                <Check aria-hidden="true" size={18} strokeWidth={2.25} />
                {t(locale, "timer.save")}
              </button>
            ) : null}
          </div>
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
          onDismiss={requestClose}
        />
      ) : null}
      {confirmRemoveOther ? (
        <Confirm
          name="delete"
          danger
          title={confirmRemoveOther.title}
          secondary={t(locale, "delete.keep")}
          primary={t(locale, "delete.remove")}
          onSecondary={confirmRemoveOther.onKeep}
          onPrimary={confirmRemoveOther.onRemove}
          onDismiss={requestClose}
        />
      ) : null}
      {confirmDelete && remove ? (
        <Confirm
          name="delete"
          danger
          title={removeTitle ?? t(locale, "delete.title")}
          secondary={t(locale, "delete.keep")}
          primary={t(locale, "delete.remove")}
          onSecondary={() => setConfirmDelete(false)}
          onPrimary={removeEntry}
          onDismiss={requestClose}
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
  onDismiss,
}: {
  name: "discard" | "delete";
  title: string;
  secondary: string;
  primary: string;
  danger?: boolean;
  onSecondary: () => void;
  onPrimary: () => void;
  /** A tap on the dimmed page closes the sheet and changes nothing. */
  onDismiss: () => void;
}) {
  const titleId = `sky-edit-${name}-title`;
  // The two outcomes read the same in both dialogs: leave the entry alone, or act on it.
  const secondaryAction = name === "discard" ? "discard-leave" : "delete-keep";
  const primaryAction = name === "discard" ? "discard-save" : "delete-remove";
  // Deleting cannot be undone, so Manter is the strong choice there.
  const secondaryClass = danger ? "sky-btn sky-btn-pri" : "sky-btn";
  const primaryClass = danger ? "sky-btn" : "sky-btn sky-btn-pri";
  // Modal: focus lands on the first button, stays in the dialog, and goes back on close. No
  // return target is passed on purpose: the dialog opens from Voltar, the trash or Escape, so
  // it returns focus to whatever had it when it opened (the hook's default).
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, true);
  return (
    <>
      <div className="sky-sheet-bg" data-modal-scrim aria-hidden="true" onClick={onDismiss} />
      <div
        ref={dialogRef}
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

export function Card({ children }: { children: ReactNode }) {
  return <div className="sky-glass sky-ed-card">{children}</div>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sky-ed-row">
      <span className="sky-ed-label">{label}</span>
      <div className="sky-ed-val">{children}</div>
    </div>
  );
}

/**
 * A date and a time of day. The browser's own datetime picker follows the phone's
 * 12 or 24 hour setting, so the time is picked on two wheels of 24 hour numbers that
 * open under the row. The date stays the phone's own date picker, laid over its chip.
 */
export function StampRow({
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
  const [open, toggle] = useDrum(id);
  const date = fromDatetimeLocal(value);
  const day = value.slice(0, 10);
  const hour = date ? date.getHours() : 0;
  const minute = date ? date.getMinutes() : 0;
  const compose = (nextDay: string, nextHour: number, nextMinute: number) =>
    nextDay ? `${nextDay}T${pad2(nextHour)}:${pad2(nextMinute)}` : "";
  return (
    <>
      <div className="sky-ed-row" role="group" aria-label={label}>
        <span className="sky-ed-label">{label}</span>
        <span className="sky-ed-val">
          <span className="sky-ed-chip sky-ed-over">
            <span className="sky-ed-shown">{date ? formatDayStamp(date, locale) : "—"}</span>
            <input
              id={id}
              type="date"
              aria-label={t(locale, "pick.date")}
              value={day}
              onChange={(event) => onChange(compose(event.target.value, hour, minute))}
              onClick={(event) => {
                // A desktop browser only opens its calendar from the input's tiny icon; a tap
                // anywhere on the chip should open it, as it does on a phone.
                try {
                  event.currentTarget.showPicker?.();
                } catch {
                  // Not supported or not allowed here: the input itself still works.
                }
              }}
            />
          </span>
          <button
            type="button"
            id={`${id}-time`}
            className="sky-ed-chip sky-ed-time"
            aria-expanded={open}
            aria-controls={`${id}-drum`}
            aria-label={`${label}, ${t(locale, "pick.time")}`}
            disabled={!day}
            onClick={toggle}
          >
            <span className="sky-ed-shown">{date ? formatClock(date) : "—"}</span>
          </button>
        </span>
      </div>
      {open && day ? (
        <Drum id={`${id}-drum`}>
          <Wheel
            id={`${id}-hour`}
            label={t(locale, "pick.hour")}
            value={hour}
            max={23}
            onChange={(next) => onChange(compose(day, next, minute))}
          />
          <WheelSep>:</WheelSep>
          <Wheel
            id={`${id}-minute`}
            label={t(locale, "pick.minute")}
            value={minute}
            max={59}
            onChange={(next) => onChange(compose(day, hour, next))}
          />
        </Drum>
      ) : null}
    </>
  );
}

/**
 * An instant the form works out rather than asks for, such as the end of a feed (its start plus
 * the sides and the pause). Plain text, not chips, so it does not look like something to tap.
 */
export function EndRow({ label, at, locale }: { label: string; at: string; locale: Locale }) {
  const date = new Date(at);
  return (
    <Row label={label}>
      <span className="sky-ed-derived sky-tabular" data-field="derived-end">
        {formatDayStamp(date, locale)} · {formatClock(date)}
      </span>
    </Row>
  );
}

/**
 * A length of time: hours, minutes and seconds on three wheels that open under the row.
 * With maxMs the wheels stop at that length, so a pause cannot be longer than what it
 * sits inside.
 */
export function DurationRow({
  id,
  label,
  valueMs,
  maxMs,
  locale,
  onChange,
}: {
  id: string;
  label: string;
  valueMs: number;
  maxMs?: number;
  locale: Locale;
  onChange: (ms: number) => void;
}) {
  const [open, toggle] = useDrum(id);
  const capSeconds =
    maxMs === undefined ? 23 * 3600 + 59 * 60 + 59 : Math.max(0, Math.floor(maxMs / 1000));
  const totalSeconds = Math.min(capSeconds, Math.max(0, Math.floor(valueMs / 1000)));
  const hours = Math.min(23, Math.floor(totalSeconds / 3600));
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const capHours = Math.min(23, Math.floor(capSeconds / 3600));
  const capMinutes = Math.floor((capSeconds % 3600) / 60);
  const minuteMax = hours >= capHours ? capMinutes : 59;
  const secondMax = hours >= capHours && minutes >= capMinutes ? capSeconds % 60 : 59;
  const compose = (h: number, m: number, s: number) =>
    Math.min(capSeconds, (h * 60 + m) * 60 + s) * 1000;
  return (
    <>
      <div className="sky-ed-row" role="group" aria-label={label}>
        <span className="sky-ed-label">{label}</span>
        <span className="sky-ed-val">
          <button
            type="button"
            id={id}
            className="sky-ed-chip sky-ed-time sky-tabular"
            aria-expanded={open}
            aria-controls={`${id}-drum`}
            onClick={toggle}
          >
            <span className="sky-ed-shown">{formatExactDuration(valueMs, locale)}</span>
          </button>
        </span>
      </div>
      {open ? (
        <Drum id={`${id}-drum`}>
          <Wheel
            id={`${id}-hour`}
            label={t(locale, "pick.hour")}
            value={hours}
            max={capHours}
            unit="h"
            onChange={(next) => onChange(compose(next, minutes, seconds))}
          />
          <Wheel
            id={`${id}-minute`}
            label={t(locale, "pick.minute")}
            value={minutes}
            max={minuteMax}
            unit="min"
            onChange={(next) => onChange(compose(hours, next, seconds))}
          />
          <Wheel
            id={`${id}-second`}
            label={t(locale, "pick.second")}
            value={seconds}
            max={secondMax}
            unit={secondsUnit(locale)}
            onChange={(next) => onChange(compose(hours, minutes, next))}
          />
        </Drum>
      ) : null}
    </>
  );
}

export function NoteRow({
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

/** Takes a stopped timer back to running, from its edit page. */
export function ResumeButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <LogButton className="sky-btn sky-btn-pri sky-ed-stop" glyph="start" onClick={onClick}>
      {label}
    </LogButton>
  );
}

/** `running` is false for a paused feed: Terminar is there, but nothing is ticking, so no pulse. */
export function StopButton({
  label,
  onClick,
  running = true,
}: {
  label: string;
  onClick: () => void;
  running?: boolean;
}) {
  return (
    <LogButton
      className="sky-btn sky-btn-pri sky-ed-stop"
      glyph="stop"
      running={running}
      onClick={onClick}
    >
      {label}
    </LogButton>
  );
}
