"use client";

import { Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { setReminder } from "@/naptap/domain/log/reminders.ts";
import {
  MAX_DAILY_TIMES,
  targetName,
  type Reminder,
  type ReminderTarget,
} from "@/naptap/domain/reminders.ts";
import type { EventType, Locale } from "@/naptap/domain/types.ts";
import { fill, t } from "@/naptap/i18n.ts";
import { Wheel, WheelSep } from "@/naptap/logger/drum.tsx";
import { EditFrame } from "@/naptap/logger/edit-frame.tsx";
import { Card, DurationRow, SwitchRow } from "@/naptap/logger/rows.tsx";
import { useFormProblem } from "@/naptap/logger/use-form-problem.ts";
import { WheelSheet } from "@/naptap/logger/wheel-sheet.tsx";
import { useLog } from "@/naptap/storage/store.tsx";
import { ActivityGlyph } from "@/naptap/ui/activity-glyph";
import { colorClass } from "@/naptap/ui/event-color.ts";
import {
  draftToInput,
  formatClockParts,
  initialReminderDraft,
  isReminderDirty,
  isTimerTarget,
  nextDailyTime,
  parseClockParts,
} from "./reminder-draft.ts";

type TimeRow = { id: number; time: string };

/**
 * One type's reminder form: "After the last one" (0–48h duration wheel) and up to four daily
 * 24-hour times, saved with Guardar in the dock.
 */
export function ReminderTypeForm({
  target,
  custom,
  saved,
  onClose,
}: {
  target: ReminderTarget;
  custom: EventType | null;
  saved: Reminder | undefined;
  onClose: () => void;
}) {
  const { store, commit } = useLog();
  const locale = store.locale;
  const initial = initialReminderDraft(saved);
  const [afterOn, setAfterOn] = useState(initial.afterOn);
  const [afterMs, setAfterMs] = useState(initial.afterMs);
  const nextRowId = useRef(initial.times.length + 1);
  const [rows, setRows] = useState<TimeRow[]>(() =>
    initial.times.map((time, index) => ({ id: index + 1, time })),
  );
  const [openedId, setOpenedId] = useState<number | null>(null);
  const problem = useFormProblem();

  const times = rows.map((row) => row.time);
  const draft = { afterOn, afterMs, times };
  const dirty = isReminderDirty(saved, draft);
  const afterRefused = problem.refused === "reminder.problem.after";
  const timesRefused = problem.refused === "reminder.problem.times";
  const atMaxTimes = rows.length >= MAX_DAILY_TIMES;
  const timerType = isTimerTarget(target, store.eventTypes);

  function addTime() {
    if (atMaxTimes) return;
    const id = nextRowId.current;
    nextRowId.current += 1;
    const time = nextDailyTime(times);
    problem.clear();
    setRows((current) => [...current, { id, time }]);
    setOpenedId(id);
  }

  function updateTime(id: number, time: string) {
    problem.clear();
    setRows((current) => current.map((row) => (row.id === id ? { ...row, time } : row)));
  }

  function removeTime(id: number) {
    problem.clear();
    setRows((current) => current.filter((row) => row.id !== id));
    setOpenedId((current) => (current === id ? null : current));
  }

  function save(): boolean {
    const outcome = commit((state, at) => setReminder(state, target, draftToInput(draft), at));
    return problem.stored(outcome, locale);
  }

  const title = custom ? custom.name : (targetName(target, store.eventTypes, locale) ?? "");
  const tone = custom ? `naptap-kind-custom${colorClass(custom)}` : `naptap-kind-${target.kind}`;
  const glyph = custom ? (
    <ActivityGlyph kind="custom" icon={custom.icon} size="row" />
  ) : (
    <ActivityGlyph kind={target.kind === "custom" ? "sleep" : target.kind} size="row" />
  );

  return (
    <EditFrame
      tone={tone}
      glyph={glyph}
      title={title}
      subtitle={t(locale, "reminder.title")}
      dirty={dirty}
      problem={afterRefused || timesRefused ? null : problem.text}
      locale={locale}
      save={save}
      remove={null}
      onClose={onClose}
    >
      <div className="naptap-reminders-cards">
        <Card>
          <SwitchRow
            action="reminder-after-toggle"
            label={t(locale, "reminder.afterLast")}
            on={afterOn}
            onToggle={() => problem.edit(setAfterOn, !afterOn)}
          />
          {afterOn ? (
            <>
              <DurationRow
                id="reminder-after-duration"
                label={t(locale, "reminder.interval")}
                valueMs={afterMs}
                maxHours={48}
                seconds={false}
                locale={locale}
                onChange={(value) => problem.edit(setAfterMs, value)}
              />
              {afterRefused ? (
                <p role="alert" className="naptap-edit-problem naptap-reminders-inline-problem">
                  {problem.text}
                </p>
              ) : null}
              {timerType ? (
                <p className="naptap-muted naptap-reminders-hint">{t(locale, "reminder.countsFromEnd")}</p>
              ) : null}
            </>
          ) : null}
        </Card>

        <Card>
          <div className="naptap-edit-row naptap-reminders-times-head">
            <span className="naptap-edit-label">{t(locale, "reminder.dailyTimes")}</span>
          </div>
          {rows.map((row) => (
            <DailyTimeRow
              key={row.id}
              id={`reminder-time-${row.id}`}
              value={row.time}
              locale={locale}
              defaultOpen={row.id === openedId}
              onChange={(value) => updateTime(row.id, value)}
              onRemove={() => removeTime(row.id)}
            />
          ))}
          {timesRefused ? (
            <p role="alert" className="naptap-edit-problem naptap-reminders-inline-problem">
              {problem.text}
            </p>
          ) : null}
          <div className="naptap-reminders-times-foot">
            {atMaxTimes ? (
              <p className="naptap-muted naptap-reminders-cap">{t(locale, "reminder.maxTimes")}</p>
            ) : null}
            <button
              type="button"
              className="naptap-button naptap-reminders-add"
              data-action="reminder-add-time"
              disabled={atMaxTimes}
              onClick={addTime}
            >
              <Plus aria-hidden="true" size={18} />
              {t(locale, "reminder.addTime")}
            </button>
          </div>
        </Card>
      </div>
    </EditFrame>
  );
}

function DailyTimeRow({
  id,
  value,
  locale,
  defaultOpen,
  onChange,
  onRemove,
}: {
  id: string;
  value: string;
  locale: Locale;
  defaultOpen: boolean;
  onChange: (value: string) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // Adicionar hora opens the sheet of a new row, and the fourth one disables that button.
  const chipRef = useRef<HTMLButtonElement>(null);
  const { hour, minute } = parseClockParts(value);
  return (
    <>
      <div className="naptap-edit-row naptap-reminders-time-row">
        <button
          ref={chipRef}
          type="button"
          id={id}
          className="naptap-edit-chip naptap-edit-time naptap-tabular naptap-reminders-time-chip"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${t(locale, "pick.time")} ${value}`}
          onClick={() => setOpen(true)}
        >
          <span className="naptap-edit-shown">{value}</span>
        </button>
        <button
          type="button"
          className="naptap-reminders-remove"
          data-action="reminder-remove-time"
          aria-label={fill(t(locale, "reminder.removeTime"), { time: value })}
          onClick={onRemove}
        >
          <X aria-hidden="true" size={18} />
        </button>
      </div>
      {open ? (
        <WheelSheet
          id={id}
          title={t(locale, "pick.time")}
          locale={locale}
          returnFocus={chipRef}
          onClose={() => setOpen(false)}
        >
          <Wheel
            id={`${id}-hour`}
            label={t(locale, "pick.hour")}
            value={hour}
            max={23}
            onChange={(next) => onChange(formatClockParts(next, minute))}
          />
          <WheelSep>:</WheelSep>
          <Wheel
            id={`${id}-minute`}
            label={t(locale, "pick.minute")}
            value={minute}
            max={59}
            onChange={(next) => onChange(formatClockParts(hour, next))}
          />
        </WheelSheet>
      ) : null}
    </>
  );
}
