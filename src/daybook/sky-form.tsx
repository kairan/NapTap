"use client";

import { ArrowLeft, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { fromDatetimeLocal } from "../lib/time.ts";
import { t } from "./i18n.ts";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";
import { NOTE_MAX_LENGTH, noteCounterLabel } from "./note-counter.ts";
import {
  formatClock,
  formatDayStamp,
  formatDuration,
  fromDurationInput,
  toDurationInput,
} from "./time.ts";
import type { Locale } from "./types.ts";

/**
 * The Sky page around a form for one entry: the page frame, its rows and its confirms.
 * Editing an entry (sky-edit-screen.tsx) and starting one (sky-new-screen.tsx) share it.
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
  /** The remove question naming the entry, such as "Remover a mamada das 16:03?". */
  removeTitle?: string;
  /**
   * A remove question about something other than the entry, such as one of the event types
   * listed on the page. Back dismisses it first, like the others.
   */
  confirmRemoveOther?: { title: string; onKeep: () => void; onRemove: () => void } | null;
  onClose: () => void;
  /**
   * The page's main actions (Iniciar, Parar, a side, a diaper condition). They dock at the
   * bottom with Voltar and Guardar, where one thumb reaches them.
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
      {remove ? (
        <header className="sky-ed-top">
          <button
            type="button"
            className="sky-ed-icon-btn"
            aria-label={t(locale, "edit.trash")}
            data-action="trash"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 aria-hidden="true" size={20} />
          </button>
        </header>
      ) : null}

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

        <div className="sky-ed-dock">
          {problem ? (
            <p role="alert" className="sky-ed-problem">
              {problem}
            </p>
          ) : null}
          {actions}
          <div className="sky-ed-foot">
            <button
              type="button"
              className="sky-btn sky-ed-back"
              aria-label={t(locale, "edit.back")}
              onClick={requestClose}
            >
              <ArrowLeft aria-hidden="true" />
              {t(locale, "edit.back")}
            </button>
            {save ? (
              <button
                type="submit"
                className={`sky-btn${quietSave ? "" : " sky-btn-pri"} sky-ed-save`}
                disabled={saveDisabled}
              >
                {t(locale, "timer.save")}
              </button>
            ) : null}
          </div>
        </div>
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
      {confirmRemoveOther ? (
        <Confirm
          name="delete"
          danger
          title={confirmRemoveOther.title}
          secondary={t(locale, "delete.keep")}
          primary={t(locale, "delete.remove")}
          onSecondary={confirmRemoveOther.onKeep}
          onPrimary={confirmRemoveOther.onRemove}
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
  // Deleting cannot be undone, so Manter is the strong choice there.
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

export function StaticStamp({ label, at, locale }: { label: string; at: string; locale: Locale }) {
  const date = new Date(at);
  return (
    <Row label={label}>
      <span className="sky-ed-chip">{formatDayStamp(date, locale)}</span>
      <span className="sky-ed-chip">{formatClock(date)}</span>
    </Row>
  );
}

export function DurationRow({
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

export function StopButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="sky-btn sky-btn-pri sky-ed-stop" onClick={onClick}>
      <span className="sky-ed-stop-mark" aria-hidden="true" />
      {label}
    </button>
  );
}
