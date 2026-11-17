"use client";

import { useState } from "react";
import { LogButton } from "@/motion/log-button.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { DiaperConditionIcons } from "@/naptap/ui/diaper-icons.tsx";
import { removeEntryQuestion } from "@/naptap/domain/event-title.ts";
import { t, type MessageKey } from "@/naptap/i18n.ts";
import { deleteEntry } from "@/naptap/domain/log/entries.ts";
import { createInstant, updateInstant } from "@/naptap/domain/log/instant.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { formatAgo, fromDatetimeLocal, toDatetimeLocal } from "@/naptap/domain/time.ts";
import type { LogEntry, DiaperCondition, DoseUnit, Locale } from "@/naptap/domain/types.ts";
import { EditFrame } from "./edit-frame.tsx";
import { planInstantSave, type InstantFields, type InstantKind } from "./instant-draft.ts";
import { Card, NoteRow, StampRow } from "./rows.tsx";
import { useFormProblem } from "./use-form-problem.ts";

type InstantEntry = Extract<LogEntry, { kind: InstantKind }>;

const DIAPER_CHOICES: readonly DiaperCondition[] = ["wet", "dirty", "both"];

const DIAPER_KEYS = {
  wet: "diaper.wet",
  dirty: "diaper.dirty",
  both: "diaper.both",
} as const satisfies Record<DiaperCondition, MessageKey>;

const TITLES = {
  medicine: "medicine.title",
  diaper: "diaper.title",
  health: "health.title",
} as const satisfies Record<InstantKind, MessageKey>;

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
  const { commit, store, readNow } = useLog();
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
  const problem = useFormProblem();
  const dirty =
    name !== initialName ||
    amount !== initialAmount ||
    unit !== initialUnit ||
    title !== initialTitle ||
    condition !== initialCondition ||
    atLocal !== initialAt ||
    note !== initialNote;
  const atDate = fromDatetimeLocal(atLocal);

  function save(): boolean {
    const fields: InstantFields =
      kind === "medicine"
        ? { kind, name, amount, unit, note }
        : kind === "diaper"
          ? { kind, condition, note }
          : { kind, title, note };
    const plan = planInstantSave({
      fields,
      atLocal,
      storedAt: entry?.at,
      now: readNow(),
    });
    if ("problem" in plan) return problem.refuse(t(locale, plan.problem));
    const saved = commit((state, at) =>
      entry
        ? updateInstant(state, entry.id, plan.draft, at)
        : createInstant(state, plan.draft, at),
    );
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone={`naptap-kind-${kind}`}
      glyph={<ActivityGlyph kind={kind} size="row" />}
      title={t(locale, TITLES[kind])}
      subtitle={formatAgo(now - (atDate ? atDate.getTime() : now), locale)}
      dirty={dirty}
      problem={problem.text}
      locale={locale}
      save={save}
      remove={entry ? () => commit((state) => deleteEntry(state, entry.id)).ok : null}
      removeTitle={entry ? removeEntryQuestion(entry, locale, store.eventTypes) : undefined}
      onClose={onClose}
      actions={
        kind === "diaper" ? (
          <div className="naptap-edit-choices" role="group" aria-label={t(locale, TITLES.diaper)}>
            {DIAPER_CHOICES.map((choice) => (
              <LogButton
                key={choice}
                aria-pressed={condition === choice}
                className="naptap-button"
                onClick={() => problem.edit(setCondition, choice)}
              >
                <DiaperConditionIcons condition={choice} />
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
          onChange={(value) => problem.edit(setAtLocal, value)}
        />
        {kind === "medicine" ? (
          <>
            <div className="naptap-edit-row">
              <label className="naptap-edit-label" htmlFor="medicine-name">
                {t(locale, "medicine.name")}
              </label>
              <input
                id="medicine-name"
                data-field="medicine-name"
                className="naptap-edit-input"
                value={name}
                maxLength={80}
                placeholder={t(locale, "form.nameHint")}
                autoComplete="off"
                onChange={(event) => problem.edit(setName, event.target.value)}
              />
            </div>
            <div className="naptap-edit-row">
              <label className="naptap-edit-label" htmlFor="medicine-amount">
                {t(locale, "medicine.amount")}
              </label>
              <span className="naptap-edit-value">
                <input
                  id="medicine-amount"
                  data-field="medicine-amount"
                  className="naptap-edit-input naptap-edit-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  value={amount}
                  onChange={(event) => problem.edit(setAmount, event.target.value)}
                />
                <select
                  aria-label={t(locale, "medicine.amount")}
                  className="naptap-edit-unit"
                  value={unit}
                  onChange={(event) => problem.edit(setUnit, event.target.value as DoseUnit)}
                >
                  <option value="drops">{t(locale, "unit.drops")}</option>
                  <option value="ml">{t(locale, "unit.ml")}</option>
                </select>
              </span>
            </div>
          </>
        ) : null}
        {kind === "health" ? (
          <div className="naptap-edit-row">
            <label className="naptap-edit-label" htmlFor="health-title">
              {t(locale, "card.entryTitle")}
            </label>
            <input
              id="health-title"
              data-field="health-title"
              className="naptap-edit-input"
              value={title}
              maxLength={80}
              placeholder={t(locale, "form.titleHint")}
              autoComplete="off"
              onChange={(event) => problem.edit(setTitle, event.target.value)}
            />
          </div>
        ) : null}
        <NoteRow locale={locale} value={note} onChange={(value) => problem.edit(setNote, value)} />
      </Card>
    </EditFrame>
  );
}
