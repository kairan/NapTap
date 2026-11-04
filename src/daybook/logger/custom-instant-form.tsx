"use client";

import { useState } from "react";
import { ActivityGlyph } from "@/daybook/ui/activity-glyph";
import { colorClass } from "@/daybook/ui/event-color.ts";
import { removeEntryQuestion } from "@/daybook/domain/event-title.ts";
import { t } from "@/daybook/i18n.ts";
import { createCustomEntry, deleteEntry, updateCustomEntry } from "@/daybook/domain/log.ts";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { formatAgo } from "@/daybook/domain/time.ts";
import { fromDatetimeLocal, toDatetimeLocal } from "@/lib/time.ts";
import type { CustomEntry, EventColor, EventIcon, Locale } from "@/daybook/domain/types.ts";
import { EditFrame } from "./edit-frame.tsx";
import { useMeasureField } from "./measure-field.ts";
import { MeasureRow } from "./measure-row.tsx";
import { Card, NoteRow, StampRow } from "./rows.tsx";
import { instantTime } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";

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
  const { commit, store } = useDaybook();
  const [initialAt] = useState(() => toDatetimeLocal(new Date(entry ? entry.at : now)));
  const [atLocal, setAtLocal] = useState(initialAt);
  const [note, setNote] = useState(entry?.note ?? "");
  const problem = useFormProblem();
  const atDate = fromDatetimeLocal(atLocal);
  const measure = useMeasureField(entry, typeId, takesAmount);

  function save(): boolean {
    const nowDate = new Date(now);
    const time = instantTime(entry?.at, atLocal, now);
    if ("problem" in time) return problem.refuse(t(locale, time.problem));
    const { at } = time;
    const amount = measure.read();
    if (amount === "refused") return problem.refuse(t(locale, "form.amount"));
    const saved = commit((state) =>
      entry
        ? updateCustomEntry(state, entry.id, { at, amount, note }, nowDate)
        : createCustomEntry(state, { typeId, at, amount, note }, nowDate),
    );
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone={`sky-k-custom${colorClass({ color })}`}
      glyph={<ActivityGlyph kind="custom" icon={icon} size="row" />}
      title={name}
      subtitle={formatAgo(now - (atDate ? atDate.getTime() : now), locale)}
      dirty={atLocal !== initialAt || note !== (entry?.note ?? "") || measure.dirty}
      problem={problem.text}
      locale={locale}
      save={save}
      remove={entry ? () => commit((state) => deleteEntry(state, entry.id)) : null}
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
