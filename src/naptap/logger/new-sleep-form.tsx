"use client";

import { useState } from "react";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { SleepTag } from "@/naptap/ui/sleep-tag.tsx";
import { t } from "@/naptap/i18n.ts";
import { createCompletedSleep, openSleep, sleepKindFromStart, startSleep } from "@/naptap/domain/log/sleep.ts";
import type { SleepKind } from "@/naptap/domain/types.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { useFlipTap } from "@/naptap/ui/flip-tap.tsx";
import { StartButton } from "./buttons.tsx";
import { EditFrame } from "./edit-frame.tsx";
import { EditEntryScreen } from "./edit-entry-screen.tsx";
import { SleepKindRow } from "./sleep-kind-row.tsx";
import { SleepOverlapNote } from "./sleep-overlap-note.tsx";
import { Card, NoteRow, StampRow } from "./rows.tsx";
import { hourBefore, typedSpan } from "./time-rules.ts";
import { useFormProblem } from "./use-form-problem.ts";
import { useStartedId } from "./use-started-id.ts";
import { parseNote } from "./typed-text.ts";

export function NewSleepForm({ onClose }: { onClose: () => void }) {
  const { store, now, readNow, commit } = useLog();
  const locale = store.locale;
  const startedId = useStartedId(openSleep(store)?.id);
  // A sleep that already happened is typed into the card; Iniciar starts one now. The card opens
  // on the hour before now, and Guardar refuses until a time changes, so a stray tap logs nothing.
  const [initial] = useState(() => hourBefore(now));
  const [startLocal, setStartLocal] = useState(initial.start);
  const [endLocal, setEndLocal] = useState(initial.end);
  const [note, setNote] = useState("");
  // Null until the parent taps a chip: the start hour picks the kind shown. Whatever is shown
  // pressed is what Guardar or Iniciar stores, so a pressed chip is always a stored pick.
  const [chosenKind, setChosenKind] = useState<SleepKind | null>(null);
  const problem = useFormProblem();
  // Iniciar hands over to the edit page, whose Parar sits where it was.
  const allowTap = useFlipTap();
  // A tap on the chip already pressed is no change, so it does not wake Guardar on its own.
  const kindChanged = chosenKind !== null && chosenKind !== sleepKindFromStart(startLocal);
  const shownKind = chosenKind ?? sleepKindFromStart(startLocal);
  const dirty = startLocal !== initial.start || endLocal !== initial.end || note !== "" || kindChanged;

  if (startedId) return <EditEntryScreen entryId={startedId} onClose={onClose} />;

  const typed = typedSpan({ start: startLocal, end: endLocal }, initial, new Date(now), true);
  const overlapSpan = "problem" in typed ? null : { startedAt: typed.startedAt, endedAt: typed.endedAt };

  function save(): boolean {
    // Refused, not disabled: a disabled Guardar gave no reason.
    if (!dirty) return problem.refuse(t(locale, "form.untouched"));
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
      problem={problem.text}
      locale={locale}
      save={save}
      quietSave
      remove={null}
      onClose={onClose}
      actions={
        <StartButton
          label={t(locale, "timer.start")}
          action="start-sleep"
          onClick={() =>
            allowTap("timer", "start") && commit((state, at) => startSleep(state, at, shownKind))
          }
        />
      }
    >
      <Card>
        <SleepKindRow
          value={shownKind}
          byStart={sleepKindFromStart(startLocal)}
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
