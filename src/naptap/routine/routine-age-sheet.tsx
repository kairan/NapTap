"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useRef, useState, type FormEvent, type RefObject } from "react";
import { t } from "@/naptap/i18n.ts";
import { applyRoutineEdits, routineEditsChange } from "@/naptap/domain/log/routine.ts";
import {
  ageLabel,
  referenceAgeFrom,
  resolveAge,
  ROUTINE_FIELDS,
  routineDraft,
  routineEditProblem,
  type RoutineAge,
  type RoutineField,
  type Span,
} from "@/naptap/domain/routine.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { DiscardQuestion, useCloseGuard } from "@/naptap/ui/discard-question.tsx";
import { fieldLabel, problemLabel } from "./labels.ts";
import { SpanRow } from "./span-row.tsx";
import { WakeWindowRows } from "./wake-window-rows.tsx";

function RoutineAgeForm({
  row,
  locale,
  onClose,
  closeRef,
}: {
  row: RoutineAge;
  locale: Locale;
  onClose: () => void;
  closeRef: { current: (event?: Event) => void };
}) {
  const { store, commit } = useLog();
  const [draft, setDraft] = useState(() => routineDraft(resolveAge(row, store.routine)));
  // Only what the parent moved in this sheet is saved; the rest is read from the log at save time.
  const [touched, setTouched] = useState<ReadonlySet<RoutineField>>(() => new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const fields = ROUTINE_FIELDS.filter((field) => row.values[field] !== null);

  const edits: Partial<Record<RoutineField, Span>> = {};
  for (const field of touched) {
    const span = draft[field];
    if (span) edits[field] = span;
  }
  // Read from the figures, so moving a wheel and back, or Repor on an age already at the
  // reference, closes without asking.
  const dirty = routineEditsChange(store, row.fromMonth, edits);
  const { asking, stopAsking } = useCloseGuard(dirty, onClose, closeRef);

  function change(field: RoutineField, span: Span) {
    setDraft((current) => ({ ...current, [field]: span }));
    setTouched((current) => new Set(current).add(field));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    save();
  }

  // Guardar on the form and on the discard question. True when the sheet closed; false when it
  // stays open to say why.
  function save(): boolean {
    setProblem(null);
    const found = routineEditProblem(row, edits);
    if (found) {
      setProblem(problemLabel(found, locale));
      return false;
    }
    // Figures the log already holds (another tab saved them first) change nothing and are not a
    // failure: the sheet closes.
    const outcome = commit((state) => applyRoutineEdits(state, row.fromMonth, edits));
    if (outcome.ok) {
      onClose();
      return true;
    }
    // The shell's save-failed notice sits under this sheet, so the sheet says it too.
    setProblem(t(locale, outcome.how === "refused" ? outcome.problem : "notice.saveFailed"));
    return false;
  }

  function reset() {
    setProblem(null);
    setDraft(routineDraft(resolveAge(row, [])));
    setTouched(new Set(fields));
  }

  return (
    <>
      <header className="naptap-baby-head">
        <div>
          {/* While the discard question shows, its own heading is the one title in view. */}
          <Dialog.Title className={asking ? "naptap-serif sr-only" : "naptap-serif"}>{ageLabel(row, locale)}</Dialog.Title>
          <Dialog.Description className={asking ? "naptap-muted sr-only" : "naptap-muted"}>
            {t(locale, "routine.title")}
          </Dialog.Description>
        </div>
        <Dialog.Close className="naptap-edit-icon-btn" aria-label={t(locale, "routine.close")}>
          <X aria-hidden="true" size={20} />
        </Dialog.Close>
      </header>
      {asking ? (
        <DiscardQuestion
          locale={locale}
          onDiscard={() => {
            stopAsking();
            onClose();
          }}
          onSave={() => {
            // A problem is said on the form, so the question gives way to it and focus goes back
            // there; a save that closes the sheet moves no focus.
            stopAsking(!save());
          }}
        />
      ) : null}
      <form className="naptap-baby-form" noValidate hidden={asking} onSubmit={submit}>
        <div className="naptap-glass naptap-edit-card">
          {fields.map((field) => {
            const span = draft[field];
            const reference = row.values[field];
            if (!span || !reference) return null;
            if (field === "wakeWindow") {
              return (
                <WakeWindowRows
                  key={field}
                  id={`routine-${field}`}
                  wakeWindow={span}
                  reference={reference}
                  locale={locale}
                  onChange={(next) => change(field, next)}
                />
              );
            }
            return (
              <SpanRow
                key={field}
                id={`routine-${field}`}
                field={field}
                label={fieldLabel(field, locale)}
                span={span}
                reference={reference}
                locale={locale}
                onChange={(next) => change(field, next)}
              />
            );
          })}
        </div>
        {problem ? (
          <p role="alert" className="naptap-edit-problem">
            {problem}
          </p>
        ) : null}
        <button type="submit" className="naptap-button naptap-button-primary naptap-edit-save">
          {t(locale, "timer.save")}
        </button>
        <button type="button" className="naptap-button naptap-routine-reset" onClick={reset}>
          {t(locale, "routine.reset")}
        </button>
      </form>
    </>
  );
}

/** The figures of one age, on the same sheet as the baby's details. */
export function RoutineAgeSheet({
  fromMonth,
  onClose,
  container,
}: {
  fromMonth: number | null;
  onClose: () => void;
  container: RefObject<HTMLElement | null>;
}) {
  const { store } = useLog();
  const row = fromMonth === null ? null : referenceAgeFrom(fromMonth);
  // The X, Escape and a tap outside all come through here; the form decides whether to ask.
  const closeRef = useRef<(event?: Event) => void>(onClose);

  return (
    <Dialog.Root
      open={row !== null}
      onOpenChange={(next, details) => {
        if (!next) closeRef.current(details.event);
      }}
    >
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className="naptap-sheet-bg naptap-baby-bg" />
        <Dialog.Popup className="naptap-sheet naptap-baby">
          <div className="naptap-grab" />
          {row ? (
            <RoutineAgeForm
              key={row.fromMonth}
              row={row}
              locale={store.locale}
              onClose={onClose}
              closeRef={closeRef}
            />
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
