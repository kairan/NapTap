"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useState, type FormEvent, type RefObject } from "react";
import { t } from "@/naptap/i18n.ts";
import { applyRoutineEdits, routineEditsChange } from "@/naptap/domain/log/routine.ts";
import {
  ageLabel,
  referenceAgeFrom,
  resolveAge,
  ROUTINE_FIELDS,
  routineDraft,
  routineDraftProblem,
  type RoutineAge,
  type RoutineField,
  type Span,
} from "@/naptap/domain/routine.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { fieldLabel, problemLabel } from "./labels.ts";
import { SpanRow } from "./span-row.tsx";

function RoutineAgeForm({
  row,
  locale,
  onClose,
}: {
  row: RoutineAge;
  locale: Locale;
  onClose: () => void;
}) {
  const { store, commit } = useLog();
  const [draft, setDraft] = useState(() => routineDraft(resolveAge(row, store.routine)));
  // Only what the parent moved in this sheet is saved; the rest is read from the log at save time.
  const [touched, setTouched] = useState<ReadonlySet<RoutineField>>(() => new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const fields = ROUTINE_FIELDS.filter((field) => row.values[field] !== null);

  function change(field: RoutineField, span: Span) {
    setDraft((current) => ({ ...current, [field]: span }));
    setTouched((current) => new Set(current).add(field));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    setProblem(null);
    const found = routineDraftProblem(row, draft);
    if (found) {
      setProblem(problemLabel(found, locale));
      return;
    }
    const edits: Partial<Record<RoutineField, Span>> = {};
    for (const field of touched) {
      const span = draft[field];
      if (span) edits[field] = span;
    }
    // Figures the log already holds change nothing and are not a failure: the sheet closes. It is
    // read from the figures of the log the commit starts from, so another tab that saved the same
    // figures first is "nothing to do", and a refused save is never taken for it.
    let nothingToDo = false;
    const saved = commit((state) => {
      if (!routineEditsChange(state, row.fromMonth, edits)) {
        nothingToDo = true;
        return state;
      }
      return applyRoutineEdits(state, row.fromMonth, edits);
    });
    if (saved || nothingToDo) {
      onClose();
      return;
    }
    // The shell's save-failed notice sits under this sheet, so the sheet says it too.
    setProblem(t(locale, "notice.saveFailed"));
  }

  function reset() {
    setProblem(null);
    setDraft(routineDraft(resolveAge(row, [])));
    setTouched(new Set(fields));
  }

  return (
    <>
      <header className="sky-baby-head">
        <div>
          <Dialog.Title className="sky-serif">{ageLabel(row, locale)}</Dialog.Title>
          <Dialog.Description className="sky-muted">{t(locale, "routine.title")}</Dialog.Description>
        </div>
        <Dialog.Close className="sky-ed-icon-btn" aria-label={t(locale, "routine.close")}>
          <X aria-hidden="true" size={20} />
        </Dialog.Close>
      </header>
      <form className="sky-baby-form" noValidate onSubmit={save}>
        <div className="sky-glass sky-ed-card">
          {fields.map((field) => {
            const span = draft[field];
            const reference = row.values[field];
            if (!span || !reference) return null;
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
          <p role="alert" className="sky-ed-problem">
            {problem}
          </p>
        ) : null}
        <button type="submit" className="sky-btn sky-btn-pri sky-ed-save">
          {t(locale, "timer.save")}
        </button>
        <button type="button" className="sky-btn sky-routine-reset" onClick={reset}>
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

  return (
    <Dialog.Root
      open={row !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className="sky-sheet-bg sky-baby-bg" />
        <Dialog.Popup className="sky-sheet sky-baby sky-routine-sheet">
          <div className="sky-grab" />
          {row ? (
            <RoutineAgeForm
              key={row.fromMonth}
              row={row}
              locale={store.locale}
              onClose={onClose}
            />
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
