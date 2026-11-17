"use client";

import { ArrowLeft, Check, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { goneTitle } from "@/naptap/domain/event-title.ts";
import { t } from "@/naptap/i18n.ts";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { afterSuccessfulSave, backStep, type Confirm } from "./logger-close.ts";
import { useModalFocus } from "@/naptap/ui/use-modal-focus.ts";
import type { EventType, Locale, LogEntry } from "@/naptap/domain/types.ts";

/**
 * The page around a form for one entry: the frame, its dock and its confirms.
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
  /** The quieter Guardar of a page whose strongest action is somewhere else (Iniciar, Parar, Terminar). */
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
  confirmRemoveOther?: { title: string; onKeep: () => void; onRemove: () => void; problem: string | null } | null;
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
  // The page's own question; "other" belongs to the caller, so it comes in as a prop.
  const [question, setQuestion] = useState<"delete" | "discard" | null>(null);
  const confirm: Confirm = confirmRemoveOther ? "other" : question;
  const confirmDiscard = confirm === "discard";
  const confirmDelete = confirm === "delete";
  const [removeFailed, setRemoveFailed] = useState(false);

  function requestClose() {
    switch (backStep(confirm, dirty)) {
      case "dismiss":
        if (confirm === "other") return confirmRemoveOther?.onKeep();
        setRemoveFailed(false);
        setQuestion(null);
        return;
      case "ask-discard":
        return setQuestion("discard");
      case "close":
        return onClose();
    }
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
      setQuestion(null);
      return;
    }
    onClose();
  }

  function removeEntry() {
    if (!remove) return;
    const removed = remove();
    // The sheet stays open on a failed write and says so: it covers the shell's notice.
    setRemoveFailed(!removed);
    afterSuccessfulSave(removed, () => {
      setQuestion(null);
      onClose();
    });
  }

  return (
    <div className="naptap-edit" data-testid="naptap-edit">
      <header className="naptap-edit-top">
        <button
          type="button"
          className="naptap-edit-icon-btn"
          aria-label={t(locale, "edit.back")}
          data-action="back"
          onClick={requestClose}
        >
          <ArrowLeft aria-hidden="true" size={20} />
        </button>
        {remove ? (
          <button
            type="button"
            className="naptap-edit-icon-btn"
            aria-label={t(locale, "edit.trash")}
            data-action="trash"
            onClick={() => setQuestion("delete")}
          >
            <Trash2 aria-hidden="true" size={20} />
          </button>
        ) : null}
      </header>

      <form className="naptap-edit-form" onSubmit={submit}>
        <div className={`naptap-edit-body${children || after ? "" : " is-bare"}`}>
          <div className="naptap-edit-hero">
            <span className={`naptap-edit-icon ${tone}${running ? " is-running" : ""}`}>{glyph}</span>
            <h1 className="naptap-serif">{title}</h1>
            {subtitle ? <p className="naptap-muted">{subtitle}</p> : null}
            {hero ? <span className="naptap-edit-big naptap-serif">{hero}</span> : null}
          </div>
          {children}
          {after}
        </div>

        {problem || actions || save ? (
          <div className="naptap-edit-dock">
            {problem ? (
              <p role="alert" className="naptap-edit-problem">
                {problem}
              </p>
            ) : null}
            {actions}
            {save ? (
              <button
                type="submit"
                className={`naptap-button${quietSave ? "" : " naptap-button-primary"} naptap-edit-save`}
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
          // A refused or failed save closes this sheet, so the form shows why under it.
          problem={null}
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
          problem={confirmRemoveOther.problem}
        />
      ) : null}
      {confirmDelete && remove ? (
        <Confirm
          name="delete"
          danger
          title={removeTitle ?? t(locale, "delete.title")}
          secondary={t(locale, "delete.keep")}
          primary={t(locale, "delete.remove")}
          onSecondary={() => {
            setRemoveFailed(false);
            setQuestion(null);
          }}
          onPrimary={removeEntry}
          onDismiss={requestClose}
          problem={removeFailed ? t(locale, "notice.saveFailedRetry") : null}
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
  problem,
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
  /** Required, like ConfirmSheet's: a sheet covers the shell's save-failed notice. */
  problem: string | null;
}) {
  const titleId = `sky-edit-${name}-title`;
  // The two outcomes read the same in both dialogs: leave the entry alone, or act on it.
  const secondaryAction = name === "discard" ? "discard-leave" : "delete-keep";
  const primaryAction = name === "discard" ? "discard-save" : "delete-remove";
  // Deleting cannot be undone, so Manter is the strong choice there.
  const secondaryClass = danger ? "naptap-button naptap-button-primary" : "naptap-button";
  const primaryClass = danger ? "naptap-button" : "naptap-button naptap-button-primary";
  // Modal: focus lands on the first button, stays in the dialog, and goes back on close. No
  // return target is passed on purpose: the dialog opens from Voltar, the trash or Escape, so
  // it returns focus to whatever had it when it opened (the hook's default).
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, true);
  return (
    <>
      <div className="naptap-sheet-bg" data-modal-scrim aria-hidden="true" onClick={onDismiss} />
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-action={`${name}-confirm`}
        className="naptap-sheet"
      >
        <div className="naptap-grab" />
        <h2 id={titleId}>{title}</h2>
        {problem ? (
          <p role="alert" className="naptap-edit-problem">
            {problem}
          </p>
        ) : null}
        <div className="naptap-edit-confirm-acts">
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

/**
 * What a logger page becomes when what it was about was removed elsewhere (another tab, the
 * assistant's Desfazer): the page stays and says so, instead of vanishing with what was typed.
 * Nothing is left to save or remove, so the dock holds only the message; Voltar leaves.
 * `entry` is the entry as it last stood, or null for a new entry; `what` names what went.
 */
export function GonePage({
  what,
  entry,
  type,
  eventTypes,
  locale,
  onClose,
}: {
  what: "entry" | "type";
  entry: LogEntry | null;
  type: EventType | null;
  eventTypes: readonly EventType[];
  locale: Locale;
  onClose: () => void;
}) {
  const custom = entry === null || entry.kind === "custom";
  const icon = type?.icon ?? "star";
  return (
    <EditFrame
      tone={custom ? `naptap-kind-custom${colorClass(type)}` : `naptap-kind-${entry.kind}`}
      glyph={
        custom ? <ActivityGlyph kind="custom" icon={icon} size="row" /> : <ActivityGlyph kind={entry.kind} size="row" />
      }
      title={entry ? goneTitle(entry, locale, eventTypes) : (type?.name ?? t(locale, "form.goneTitle"))}
      dirty={false}
      problem={t(locale, what === "entry" ? "form.entryGone" : "form.typeGone")}
      locale={locale}
      save={null}
      remove={null}
      onClose={onClose}
    />
  );
}
