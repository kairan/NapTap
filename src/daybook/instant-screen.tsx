"use client";

import { Droplets, Folder, Pill, Thermometer, X, type LucideIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { fromDatetimeLocal, toDatetimeLocal } from "../lib/time.ts";
import {
  ActivityMark,
  AttachmentsRow,
  DetailCard,
  DetailRow,
  EditHeading,
  LoggerShell,
  NotesBlock,
  SaveButton,
  StampField,
  TrashButton,
  rowIcons,
} from "./edit-card";
import { t } from "./i18n.ts";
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
  const atDate = fromDatetimeLocal(atLocal);
  const subtitle = formatAgo(now - (atDate ? atDate.getTime() : now), locale);

  function save(event: FormEvent) {
    event.preventDefault();
    const parsed = fromDatetimeLocal(atLocal);
    const at = parsed ? parsed.toISOString() : new Date(now).toISOString();
    const nowDate = new Date(now);
    let draft;
    if (kind === "medicine") {
      draft = {
        kind: "medicine" as const,
        name,
        amount: Number(amount),
        unit,
        at,
        note,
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
        title,
        at,
        note,
      };
    }
    const saved = commit((state) =>
      entryId ? updateInstant(state, entryId, draft, nowDate) : createInstant(state, draft, nowDate),
    );
    if (!saved) return;
    onClose();
  }

  function trash() {
    if (!entryId) {
      onClose();
      return;
    }
    const saved = commit((state) => deleteEntry(state, entryId));
    if (!saved) return;
    onClose();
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
    <LoggerShell onClose={onClose}>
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
                onClick={() => setCondition(choice)}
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
            <StampField id={`${kind}-at`} value={atLocal} locale={locale} onChange={setAtLocal} />
          </DetailRow>
          {kind === "medicine" ? (
            <NameRow
              icon={Folder}
              label={t(locale, "card.group")}
              value={name}
              onChange={setName}
            />
          ) : null}
          {kind === "health" ? (
            <NameRow
              label={t(locale, "health.title")}
              value={title}
              onChange={setTitle}
            />
          ) : null}
          {kind === "medicine" ? (
            <DetailRow icon={rowIcons.amount} label={t(locale, "card.amount")}>
              <input
                type="number"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className="w-12 rounded-lg bg-[#1b1f26] px-2 py-1 text-center outline-none"
              />
              <select
                value={unit}
                onChange={(event) => setUnit(event.target.value as DoseUnit)}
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
            counter={`${note.length}/3000`}
            onChange={setNote}
          />
          <AttachmentsRow locale={locale} />
        </DetailCard>
        <SaveButton label={t(locale, "timer.save")} />
      </form>
    </LoggerShell>
  );
}

function NameRow({
  icon: Icon,
  label,
  value,
  onChange,
}: {
  icon?: LucideIcon;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-white/5 py-3">
      {Icon ? <Icon className="size-4 shrink-0 text-white/55" aria-hidden="true" /> : null}
      <span className="text-sm text-white/80">{label}</span>
      <input
        value={value}
        maxLength={80}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
        className="ml-auto w-32 bg-transparent text-right underline decoration-white/80 underline-offset-4 outline-none"
      />
      {value ? (
        <button type="button" className="text-white/60" onClick={() => onChange("")} aria-label="Clear">
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
