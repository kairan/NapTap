"use client";

import { useState } from "react";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { t } from "@/naptap/i18n.ts";
import { createCompletedCustomTimer, startCustomTimer } from "@/naptap/domain/log/custom.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import type { CustomEntry, EventType } from "@/naptap/domain/types.ts";
import { StartButton } from "./buttons.tsx";
import { EditFrame } from "./edit-frame.tsx";
import { EditEntryScreen } from "./edit-entry-screen.tsx";
import { useMeasureField } from "./measure-field.ts";
import { MeasureRow } from "./measure-row.tsx";
import { Card, NoteRow, StampRow } from "./rows.tsx";
import { hourBefore, typedSpan } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { useStartedId } from "./use-started-id.ts";

type TimerCustom = Extract<CustomEntry, { mode: "timer" }>;

export function NewCustomTimerForm({
  eventType,
  onClose,
}: {
  eventType: EventType;
  onClose: () => void;
}) {
  const { store, now, readNow, commit } = useLog();
  const locale = store.locale;
  const open = store.entries.find(
    (entry): entry is TimerCustom =>
      entry.kind === "custom" &&
      entry.mode === "timer" &&
      entry.typeId === eventType.id &&
      entry.endedAt === null,
  );
  const startedId = useStartedId(open?.id);
  // Like a sleep: one that already happened is typed into the card and saved with Guardar,
  // Iniciar starts one now. The card opens on the hour before now; Guardar waits for a change.
  const [initial] = useState(() => hourBefore(now));
  const [startLocal, setStartLocal] = useState(initial.start);
  const [endLocal, setEndLocal] = useState(initial.end);
  const [note, setNote] = useState("");
  const problem = useFormProblem();
  // Iniciar hands over to the edit page, whose Parar sits where it was.
  const allowTap = useFlipTap();
  const measure = useMeasureField(null, eventType.id, eventType.amount === true);
  const dirty =
    startLocal !== initial.start || endLocal !== initial.end || note !== "" || measure.dirty;

  if (startedId) return <EditEntryScreen entryId={startedId} onClose={onClose} />;

  function save(): boolean {
    const span = typedSpan({ start: startLocal, end: endLocal }, initial, new Date(readNow()), false);
    if ("problem" in span) return problem.refuse(t(locale, span.problem));
    const amount = measure.read();
    if (amount === "refused") return problem.refuse(t(locale, "form.amount"));
    const saved = commit((state, at) =>
      createCompletedCustomTimer(state, { typeId: eventType.id, ...span, amount, note }, at),
    );
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone={`naptap-kind-custom${colorClass(eventType)}`}
      glyph={<ActivityGlyph kind="custom" icon={eventType.icon} size="row" />}
      title={eventType.name}
      dirty={dirty}
      problem={problem.text}
      locale={locale}
      save={save}
      quietSave
      saveDisabled={!dirty}
      remove={null}
      onClose={onClose}
      actions={
        <StartButton
          label={t(locale, "timer.start")}
          action="start-custom-timer"
          onClick={() =>
            allowTap("timer", "start") && commit((state, at) => startCustomTimer(state, eventType.id, at))
          }
        />
      }
    >
      <Card>
        <StampRow
          id="custom-timer-start"
          label={t(locale, "card.started")}
          value={startLocal}
          locale={locale}
          onChange={(value) => problem.edit(setStartLocal, value)}
        />
        <StampRow
          id="custom-timer-end"
          label={t(locale, "card.ended")}
          value={endLocal}
          locale={locale}
          onChange={(value) => problem.edit(setEndLocal, value)}
        />
        <MeasureRow field={measure} locale={locale} onEdit={problem.clear} />
        <NoteRow locale={locale} value={note} onChange={(value) => problem.edit(setNote, value)} />
      </Card>
    </EditFrame>
  );
}
