"use client";

import { useState } from "react";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { removeEntryQuestion } from "@/naptap/domain/event-title.ts";
import { t } from "@/naptap/i18n.ts";
import { createCustomEntry, updateCustomEntry } from "@/naptap/domain/log/custom.ts";
import { deleteEntry } from "@/naptap/domain/log/entries.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { formatAgo, fromDatetimeLocal, toDatetimeLocal } from "@/naptap/domain/time.ts";
import type { CustomEntry, EventColor, EventIcon, Locale } from "@/naptap/domain/types.ts";
import { EditFrame } from "./edit-frame.tsx";
import { useMeasureField } from "./measure-field.ts";
import { MeasureRow } from "./measure-row.tsx";
import { Card, NoteRow, StampRow } from "./rows.tsx";
import { instantTime } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { parseNote } from "./typed-text.ts";

type InstantCustom = Extract<CustomEntry, { mode: "instant" }>;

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
  const { commit, store, readNow } = useLog();
  const [initialAt] = useState(() => toDatetimeLocal(new Date(entry ? entry.at : now)));
  const [atLocal, setAtLocal] = useState(initialAt);
  const [note, setNote] = useState(entry?.note ?? "");
  const problem = useFormProblem();
  const atDate = fromDatetimeLocal(atLocal);
  const measure = useMeasureField(entry, typeId, takesAmount);

  function save(): boolean {
    const time = instantTime(entry?.at, atLocal, readNow());
    if ("problem" in time) return problem.refuse(t(locale, time.problem));
    const amount = measure.read();
    if (amount === "refused") return problem.refuse(t(locale, "form.amount"));
    const saved = commit((state, at) =>
      entry
        ? updateCustomEntry(state, entry.id, { at: time.at, amount, note: parseNote(note) }, at)
        : createCustomEntry(state, { typeId, at: time.at, amount, note: parseNote(note) }, at),
    );
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone={`naptap-kind-custom${colorClass({ color })}`}
      glyph={<ActivityGlyph kind="custom" icon={icon} size="row" />}
      title={name}
      subtitle={formatAgo(now - (atDate ? atDate.getTime() : now), locale)}
      dirty={atLocal !== initialAt || note !== (entry?.note ?? "") || measure.dirty}
      problem={problem.text}
      locale={locale}
      save={save}
      remove={entry ? () => commit((state) => deleteEntry(state, entry.id)).ok : null}
      removeTitle={entry ? removeEntryQuestion(entry, locale, store.eventTypes) : undefined}
      onClose={onClose}
    >
      <Card>
        <StampRow
          id="custom-at"
          label={t(locale, "card.time")}
          value={atLocal}
          locale={locale}
          onChange={(value) => problem.edit(setAtLocal, value)}
        />
        <MeasureRow field={measure} locale={locale} onEdit={problem.clear} />
        <NoteRow locale={locale} value={note} onChange={(value) => problem.edit(setNote, value)} />
      </Card>
    </EditFrame>
  );
}
