"use client";

import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import { removeEntryQuestion } from "@/naptap/domain/event-title.ts";
import { t } from "@/naptap/i18n.ts";
import { resumeCustomTimer, runningTimer, saveCustomTimer, stopCustomTimer } from "@/naptap/domain/log/custom.ts";
import { deleteEntry } from "@/naptap/domain/log/entries.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import type { EventColor, EventIcon, Locale } from "@/naptap/domain/types.ts";
import type { TimerCustomEntry } from "@/naptap/domain/entry-span.ts";
import { DockNote, ResumeButton, StopButton } from "./buttons.tsx";
import { EditFrame } from "./edit-frame.tsx";
import { useMeasureField } from "./measure-field.ts";
import { MeasureRow } from "./measure-row.tsx";
import { Card, NoteRow, StampRow } from "./rows.tsx";
import { durationLabel, runningSubtitle } from "./timer-labels.ts";
import { elapsedMs } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { useInterval } from "./use-interval.ts";
import { parseNote } from "./typed-text.ts";


/** The edit page of a timer of a custom type. Starting one is new-custom-timer-form.tsx. */
export function CustomTimerForm({
  entry,
  name,
  icon,
  color,
  takesAmount = false,
  locale,
  now,
  onClose,
}: {
  entry: TimerCustomEntry;
  name: string;
  icon: EventIcon;
  color?: EventColor;
  takesAmount?: boolean;
  locale: Locale;
  now: number;
  onClose: () => void;
}) {
  const { commit, store } = useLog();
  const form = useInterval(entry);
  const running = entry.endedAt === null;
  // Retomar runs a timer, which a type with its timer turned off does not do any more.
  const typeTimed = store.eventTypes.some((type) => type.id === entry.typeId && type.timed);
  const otherOpen = runningTimer(store, entry.typeId) !== null;
  const problem = useFormProblem();
  // Parar and Retomar take turns in one place.
  const allowTap = useFlipTap();
  const measure = useMeasureField(entry, entry.typeId, takesAmount);

  function save(): boolean {
    const amount = measure.read();
    if (amount === "refused") return problem.refuse(t(locale, "form.amount"));
    const saved = commit((state, at) =>
      saveCustomTimer(
        state,
        entry.id,
        { note: parseNote(form.note), startedAt: form.startedAt, endedAt: form.endedAt, amount },
        at,
      ),
    );
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone={`naptap-kind-custom${colorClass({ color })}`}
      glyph={<ActivityGlyph kind="custom" icon={icon} size="row" />}
      title={name}
      subtitle={runningSubtitle(locale, entry.endedAt, now)}
      hero={durationLabel(
        elapsedMs(entry, form.startedAt, form.endedAt, now),
        entry.endedAt === null,
        locale,
      )}
      running={running}
      dirty={form.dirty || measure.dirty}
      problem={problem.text}
      locale={locale}
      save={save}
      quietSave={running}
      remove={() => commit((state) => deleteEntry(state, entry.id)).ok}
      removeTitle={removeEntryQuestion(entry, locale, store.eventTypes)}
      onClose={onClose}
      actions={
        running ? (
          <StopButton
            label={t(locale, "timer.stop")}
            onClick={() => allowTap("timer", "stop") && commit((state, at) => stopCustomTimer(state, entry.id, at))}
          />
        ) : !typeTimed ? null : (
          <>
            {/* One timer of a type runs at a time: with another running, Retomar waits and says why. */}
            {otherOpen ? <DockNote text={t(locale, "form.timerRunningElsewhere")} /> : null}
            <ResumeButton
              label={t(locale, "timer.resume")}
              disabled={otherOpen}
              onClick={() => allowTap("timer", "resume") && commit((state) => resumeCustomTimer(state, entry.id))}
            />
          </>
        )
      }
    >
      <Card>
        <StampRow
          id="custom-timer-start"
          label={t(locale, "card.started")}
          value={form.startedAtLocal}
          locale={locale}
          onChange={(value) => problem.edit(form.setStartedAtLocal, value)}
        />
        {running ? null : (
          <StampRow
            id="custom-timer-end"
            label={t(locale, "card.ended")}
            value={form.endedAtLocal}
            locale={locale}
            onChange={(value) => problem.edit(form.setEndedAtLocal, value)}
          />
        )}
        <MeasureRow field={measure} locale={locale} onEdit={problem.clear} />
        <NoteRow locale={locale} value={form.note} onChange={(value) => problem.edit(form.setNote, value)} />
      </Card>
    </EditFrame>
  );
}
