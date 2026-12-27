"use client";

import { useState } from "react";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { t } from "@/naptap/i18n.ts";
import { createCompletedCustomTimer, runningTimer, startCustomTimer } from "@/naptap/domain/log/custom.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import type { EventType } from "@/naptap/domain/types.ts";
import { DockNote, StartButton } from "./buttons.tsx";
import { EditFrame } from "./edit-frame.tsx";
import { EditEntryScreen } from "./edit-entry-screen.tsx";
import { useMeasureField } from "./measure-field.ts";
import { MeasureRow } from "./measure-row.tsx";
import { Card, NoteRow, StampRow } from "./rows.tsx";
import { hourBefore, pastEnd, typedSpan } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { useStartedId } from "./use-started-id.ts";
import { parseNote } from "./typed-text.ts";


export function NewCustomTimerForm({
  eventType,
  onClose,
}: {
  eventType: EventType;
  onClose: () => void;
}) {
  const { store, now, readNow, commit } = useLog();
  const locale = store.locale;
  const running = runningTimer(store, eventType.id);
  const { startedId, follow } = useStartedId(running?.id);
  // Like a sleep: one that already happened is typed into the card and saved with Guardar,
  // Iniciar starts one now, unless one is running. The card opens on the hour before now, or before
  // the running one; Guardar refuses until a time changes.
  const [initial] = useState(() => hourBefore(pastEnd(now, running)));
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

  // Read as it is drawn: another tab may start a timer under the message, and Iniciar goes.
  const untouched = t(locale, running ? "form.untouchedPast" : "form.untouched");

  function save(): boolean {
    // Refused, not disabled: a disabled Guardar gave no reason.
    if (!dirty) return problem.refuse(untouched, "form.untouched");
    const span = typedSpan({ start: startLocal, end: endLocal }, initial, new Date(readNow()), false);
    if ("problem" in span) return problem.refuse(t(locale, span.problem));
    const amount = measure.read();
    if (amount === "refused") return problem.refuse(t(locale, "form.amount"));
    const saved = commit((state, at) =>
      createCompletedCustomTimer(state, { typeId: eventType.id, ...span, amount, note: parseNote(note) }, at),
    );
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone={`naptap-kind-custom${colorClass(eventType)}`}
      glyph={<ActivityGlyph kind="custom" icon={eventType.icon} size="row" />}
      title={eventType.name}
      dirty={dirty}
      problem={problem.refused === "form.untouched" ? untouched : problem.text}
      locale={locale}
      save={save}
      quietSave={!running}
      remove={null}
      onClose={onClose}
      actions={
        running ? (
          <DockNote text={t(locale, "form.timerRunningNew")} />
        ) : (
          <StartButton
            label={t(locale, "timer.start")}
            action="start-custom-timer"
            onClick={() => {
              problem.clear();
              if (!allowTap("timer", "start")) return;
              follow(commit((state, at) => startCustomTimer(state, eventType.id, at)));
            }}
          />
        )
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
