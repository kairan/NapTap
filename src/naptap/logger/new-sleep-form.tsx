"use client";

import { useState } from "react";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { SleepTag } from "@/naptap/ui/sleep-tag.tsx";
import { t } from "@/naptap/i18n.ts";
import { kindOfNewSleep } from "@/naptap/domain/day-plan.ts";
import { createCompletedSleep, openSleep, startSleep } from "@/naptap/domain/log/sleep.ts";
import { fromDatetimeLocal } from "@/naptap/domain/time.ts";
import type { SleepKind } from "@/naptap/domain/types.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import { DockNote, StartButton } from "./buttons.tsx";
import { EditFrame } from "./edit-frame.tsx";
import { EditEntryScreen } from "./edit-entry-screen.tsx";
import { SleepKindRow } from "./sleep-kind-row.tsx";
import { SleepOverlapNote } from "./sleep-overlap-note.tsx";
import { Card, NoteRow, StampRow } from "./rows.tsx";
import { hourBefore, pastEnd, typedSpan } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { useStartedId } from "./use-started-id.ts";
import { parseNote } from "./typed-text.ts";

export function NewSleepForm({ onClose }: { onClose: () => void }) {
  const { store, now, readNow, commit } = useLog();
  const locale = store.locale;
  const running = openSleep(store);
  const { startedId, follow } = useStartedId(running?.id);
  // A sleep that already happened is typed into the card; Iniciar starts one now, unless
  // one is running. The card opens on the hour before now, or before the running one, and Guardar
  // refuses until a time changes, so a stray tap logs nothing.
  const [initial] = useState(() => hourBefore(pastEnd(now, running)));
  const [startLocal, setStartLocal] = useState(initial.start);
  const [endLocal, setEndLocal] = useState(initial.end);
  const [note, setNote] = useState("");
  // Null until the parent taps a chip. Until a time is typed the chip shows what Iniciar would
  // start now; from then on, what the typed start is, which Guardar stores. Iniciar always starts
  // now, so with no chip tapped it asks about now. With one running there is no Iniciar: the chip
  // is about the start shown.
  const [chosenKind, setChosenKind] = useState<SleepKind | null>(null);
  const problem = useFormProblem();
  // Iniciar hands over to the edit page, whose Parar sits where it was.
  const allowTap = useFlipTap();
  const timesTyped = startLocal !== initial.start || endLocal !== initial.end;
  const start = (timesTyped || running ? fromDatetimeLocal(startLocal) : null) ?? new Date(now);
  const startKind = kindOfNewSleep(store, start);
  // A tap on the chip already pressed is no change, so it does not wake Guardar on its own.
  const kindChanged = chosenKind !== null && chosenKind !== startKind;
  const shownKind = chosenKind ?? startKind;
  const dirty = timesTyped || note !== "" || kindChanged;

  if (startedId) return <EditEntryScreen entryId={startedId} onClose={onClose} />;

  const typed = typedSpan({ start: startLocal, end: endLocal }, initial, new Date(now), true);
  const overlapSpan = "problem" in typed ? null : { startedAt: typed.startedAt, endedAt: typed.endedAt };

  // Read as it is drawn: another tab may start a timer under the message, and Iniciar goes.
  const untouched = t(locale, running ? "form.untouchedPast" : "form.untouched");

  function save(): boolean {
    // Refused, not disabled: a disabled Guardar gave no reason.
    if (!dirty) return problem.refuse(untouched, "form.untouched");
    const span = typedSpan({ start: startLocal, end: endLocal }, initial, new Date(readNow()), true);
    if ("problem" in span) return problem.refuse(t(locale, span.problem));
    const saved = commit((state, at) =>
      createCompletedSleep(state, span.startedAt, span.endedAt, at, parseNote(note), shownKind),
    );
    return problem.stored(saved, locale);
  }

  return (
    <EditFrame
      tone={`naptap-kind-sleep is-${shownKind}`}
      glyph={<ActivityGlyph kind="sleep" sleep={{ kind: shownKind, running: false }} size="row" />}
      title={t(locale, "orb.sleep")}
      titleTag={<SleepTag look={{ kind: shownKind, running: false }} locale={locale} />}
      dirty={dirty}
      problem={problem.refused === "form.untouched" ? untouched : problem.text}
      locale={locale}
      save={save}
      quietSave={!running}
      remove={null}
      onClose={onClose}
      actions={
        running ? (
          <DockNote text={t(locale, "form.sleepRunningNew")} />
        ) : (
          <StartButton
            label={t(locale, "timer.start")}
            action="start-sleep"
            onClick={() => {
              problem.clear();
              if (!allowTap("timer", "start")) return;
              follow(commit((state, at) => startSleep(state, at, chosenKind ?? kindOfNewSleep(state, at))));
            }}
          />
        )
      }
    >
      <Card>
        <SleepKindRow
          value={shownKind}
          locale={locale}
          onChange={(value) => problem.edit(setChosenKind, value)}
        />
        <StampRow
          id="sleep-start"
          label={t(locale, "card.started")}
          value={startLocal}
          locale={locale}
          onChange={(value) => problem.edit(setStartLocal, value)}
        />
        <StampRow
          id="sleep-end"
          label={t(locale, "card.ended")}
          value={endLocal}
          locale={locale}
          onChange={(value) => problem.edit(setEndLocal, value)}
        />
        <NoteRow locale={locale} value={note} onChange={(value) => problem.edit(setNote, value)} />
      </Card>
      <SleepOverlapNote locale={locale} selfId={null} span={overlapSpan} now={now} />
    </EditFrame>
  );
}
