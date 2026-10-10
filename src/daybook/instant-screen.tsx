"use client";

import { Droplets, Pill, Thermometer, X, type LucideIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { parseAmount } from "../lib/entries.ts";
import { fromDatetimeLocal, toDatetimeLocal } from "../lib/time.ts";
import {
  ActivityMark,
  DeleteConfirm,
  DetailCard,
  DetailRow,
  DiscardConfirm,
  EditHeading,
  LoggerShell,
  NotesBlock,
  SaveButton,
  StampField,
  TrashButton,
  rowIcons,
} from "./edit-card";
import { NOTE_MAX_LENGTH, noteCounterLabel } from "./note-counter.ts";
import { t, type MessageKey } from "./i18n.ts";
import { afterSuccessfulSave, closeLogger } from "./logger-close.ts";
import { createInstant, deleteEntry, updateInstant } from "./log.ts";
import type { DiaperCondition, DoseUnit } from "./types.ts";
import { formatAgo } from "./time.ts";
import { useDaybook } from "./store.tsx";

type InstantKind = "medicine" | "diaper" | "health";

const DIAPER_CHOICES: DiaperCondition[] = ["wet", "dirty", "both"];

const DIAPER_KEYS: Record<DiaperCondition, "diaper.wet" | "diaper.dirty" | "diaper.both"> = {
  wet: "diaper.wet",
  dirty: "diaper.dirty",
  both: "diaper.both",
};

const TITLES = {
  medicine: "medicine.title",
  diaper: "diaper.title",
  health: "health.title",
} as const;

export function InstantScreen({
  kind,
  entryId,
  onClose,
}: {
  kind: InstantKind;
  entryId?: string;
  onClose: () => void;
}) {
  const { store, now, commit } = useDaybook();
  const locale = store.locale;
  const existing = entryId
    ? store.entries.find((entry) => entry.id === entryId && entry.kind === kind)
    : undefined;
  const [name, setName] = useState(() =>
    existing?.kind === "medicine" ? existing.name : "",
  );
  const [amount, setAmount] = useState(() =>
    existing?.kind === "medicine" ? String(existing.amount) : "",
  );
  const [unit, setUnit] = useState<DoseUnit>(() =>
    existing?.kind === "medicine" ? existing.unit : "drops",
  );
  const [title, setTitle] = useState(() =>
    existing?.kind === "health" ? existing.title : "",
  );
  const [condition, setCondition] = useState<DiaperCondition | undefined>(() =>
    existing?.kind === "diaper" ? existing.condition : undefined,
  );
  const [atLocal, setAtLocal] = useState(() => {
    if (existing && (existing.kind === "medicine" || existing.kind === "diaper" || existing.kind === "health")) {
      return toDatetimeLocal(new Date(existing.at));
    }
    return toDatetimeLocal(new Date(now));
  });
  const [note, setNote] = useState(() => existing?.note ?? "");
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [initialAt] = useState(() => {
    if (existing && (existing.kind === "medicine" || existing.kind === "diaper" || existing.kind === "health")) {
      return toDatetimeLocal(new Date(existing.at));
    }
    return toDatetimeLocal(new Date(now));
  });
  const initialName = existing?.kind === "medicine" ? existing.name : "";
  const initialAmount = existing?.kind === "medicine" ? String(existing.amount) : "";
  const initialUnit: DoseUnit = existing?.kind === "medicine" ? existing.unit : "drops";
  const initialTitle = existing?.kind === "health" ? existing.title : "";
  const initialCondition = existing?.kind === "diaper" ? existing.condition : undefined;
  const initialNote = existing?.note ?? "";
  const dirty =
    name !== initialName ||
    amount !== initialAmount ||
    unit !== initialUnit ||
    title !== initialTitle ||
    condition !== initialCondition ||
    atLocal !== initialAt ||
    note !== initialNote;
  const atDate = fromDatetimeLocal(atLocal);
  const subtitle = formatAgo(now - (atDate ? atDate.getTime() : now), locale);

  function edit<T>(set: (value: T) => void, value: T) {
    set(value);
    setProblem(null);
  }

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

  function missingField(): MessageKey | null {
    if (kind === "medicine") {
      if (!(name.trim() || note.trim())) return "form.medicineName";
      if (parseAmount(amount) === null) return "form.medicineAmount";
      return null;
    }
    if (kind === "diaper") return condition ? null : "form.diaper";
    if (!(title.trim() || note.trim())) return "form.healthTitle";
    return null;
  }

  function saveDraft(): boolean {
    const missing = missingField();
    if (missing) {
      setProblem(missing);
      return false;
    }
    const parsed = fromDatetimeLocal(atLocal);
    const at = parsed ? parsed.toISOString() : new Date(now).toISOString();
    const nowDate = new Date(now);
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
      draft = {
        kind: "diaper" as const,
        condition,
        at,
        note,
      };
    } else {
      draft = {
        kind: "health" as const,
        title: titleTrim || noteTrim,
        at,
        note: titleTrim ? note : "",
      };
    }
    const saved = commit((state) =>
      entryId ? updateInstant(state, entryId, draft, nowDate) : createInstant(state, draft, nowDate),
    );
    if (!saved) setProblem("notice.saveFailed");
    return saved;
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!saveDraft()) return;
    onClose();
  }

  function saveAndClose() {
    if (!saveDraft()) {
      setConfirmDiscard(false);
      return;
    }
    onClose();
  }

  function trash() {
    if (!entryId) {
      onClose();
      return;
    }
    setConfirmDelete(true);
  }

  function removeEntry() {
    if (!entryId) return;
    afterSuccessfulSave(commit((state) => deleteEntry(state, entryId)), () => {
      setConfirmDelete(false);
      onClose();
    });
  }

  const mark =
    kind === "medicine" ? (
      <Pill className="size-12 -rotate-45" aria-hidden="true" />
    ) : kind === "diaper" ? (
      <Droplets className="size-12" aria-hidden="true" />
    ) : (
      <Thermometer className="size-12" aria-hidden="true" />
    );
  const color = kind === "medicine" ? "#ff5a45" : kind === "diaper" ? "#5fd0ea" : "#f0a04a";

  return (
    <LoggerShell onClose={requestClose}>
      <form className="flex min-h-full flex-col" onSubmit={save}>
        <ActivityMark color={color} running={false}>
          {mark}
        </ActivityMark>
        <EditHeading
          title={t(locale, TITLES[kind])}
          subtitle={subtitle}
          actions={<TrashButton onClick={trash} />}
        />
        {kind === "diaper" ? (
          <div className="mb-4 flex flex-wrap gap-2">
            {DIAPER_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => edit(setCondition, choice)}
                className={
                  condition === choice
                    ? "rounded-full bg-[#3aa0b8] px-4 py-2 text-sm text-white"
                    : "rounded-full border border-white/30 px-4 py-2 text-sm text-white"
                }
              >
                {t(locale, DIAPER_KEYS[choice])}
              </button>
            ))}
          </div>
        ) : null}
        <DetailCard>
          <DetailRow icon={rowIcons.time} label={t(locale, "card.time")}>
            <StampField
              id={`${kind}-at`}
              value={atLocal}
              locale={locale}
              onChange={(value) => edit(setAtLocal, value)}
            />
          </DetailRow>
          {kind === "medicine" ? (
            <NameRow
              label={t(locale, "medicine.name")}
              placeholder={t(locale, "form.nameHint")}
              value={name}
              onChange={(value) => edit(setName, value)}
              field="medicine-name"
            />
          ) : null}
          {kind === "health" ? (
            <NameRow
              label={t(locale, "card.entryTitle")}
              placeholder={t(locale, "form.titleHint")}
              value={title}
              onChange={(value) => edit(setTitle, value)}
              field="health-title"
            />
          ) : null}
          {kind === "medicine" ? (
            <DetailRow icon={rowIcons.amount} label={t(locale, "card.amount")}>
              <input
                data-field="medicine-amount"
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                onChange={(event) => edit(setAmount, event.target.value)}
                className="w-16 rounded-lg bg-[#1b1f26] px-2 py-1 text-center outline-none"
              />
              <select
                value={unit}
                onChange={(event) => edit(setUnit, event.target.value as DoseUnit)}
                className="bg-transparent outline-none"
              >
                <option value="drops">{t(locale, "unit.drops")}</option>
                <option value="ml">{t(locale, "unit.ml")}</option>
              </select>
            </DetailRow>
          ) : null}
          <NotesBlock
            locale={locale}
            value={note}
            counter={noteCounterLabel(note.length)}
            onChange={(value) => edit(setNote, value.slice(0, NOTE_MAX_LENGTH))}
          />
        </DetailCard>
        {problem ? (
          <p role="alert" className="mt-4 text-center text-sm text-[#ff8d7a]">
            {t(locale, problem)}
          </p>
        ) : null}
        <SaveButton label={t(locale, "timer.save")} />
      </form>
      <DiscardConfirm
        locale={locale}
        open={confirmDiscard}
        onDiscard={onClose}
        onSave={saveAndClose}
      />
      <DeleteConfirm
        locale={locale}
        open={confirmDelete}
        onKeep={() => setConfirmDelete(false)}
        onRemove={removeEntry}
      />
    </LoggerShell>
  );
}

function NameRow({
  icon: Icon,
  label,
  placeholder,
  value,
  onChange,
  field,
}: {
  icon?: LucideIcon;
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  field: string;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-white/5 py-3">
      {Icon ? <Icon className="size-4 shrink-0 text-white/55" aria-hidden="true" /> : null}
      <span className="text-sm text-white/80">{label}</span>
      <input
        data-field={field}
        value={value}
        maxLength={80}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
        className="ml-auto w-40 bg-transparent text-right text-white underline decoration-white/80 underline-offset-4 outline-none placeholder:text-white/35"
      />
      {value ? (
        <button type="button" className="text-white/60" onClick={() => onChange("")} aria-label="Clear">
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
