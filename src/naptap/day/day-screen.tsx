"use client";

import { useMemo, useState, type ReactNode } from "react";
import { dayKey, isSameDay } from "@/naptap/domain/time.ts";
import { babyInitial } from "@/naptap/domain/baby-initial.ts";
import { dayJournal } from "@/naptap/domain/journal-layout.ts";
import { dayRoutine } from "@/naptap/domain/day-routine.ts";
import type { LoggerRoute } from "@/naptap/logger/logger-route.ts";
import { nowState } from "@/naptap/domain/now-state.ts";
import { nextSleepOnDay } from "@/naptap/domain/wake-window.ts";
import type { QuickAction } from "@/naptap/domain/quick-log.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { AddSheet } from "@/naptap/ui/add-sheet.tsx";
import { parseDayKey } from "@/naptap/domain/view.ts";
import { DayHeader } from "./day-header.tsx";
import { DayRoutine } from "./day-routine.tsx";
import { journalTitle } from "./journal-labels.ts";
import { JournalTrack } from "./journal-track.tsx";
import { JournalWeek } from "./journal-week.tsx";
import { LiveCards } from "./live-cards.tsx";
import { liveSessions } from "./live-sessions.ts";

type DayScreenProps = {
  day: Date;
  onEdit: (id: string) => void;
  onOpenLogger: (target: LoggerRoute) => void;
  onAvatar: () => void;
  onSelectDay: (key: string) => void;
  onQuickLog: (action: QuickAction) => void;
  // Flips Dia to Semana; drawn beside the avatar.
  viewSwitch: ReactNode;
};

export function DayScreen({
  day,
  onEdit,
  onOpenLogger,
  onAvatar,
  onSelectDay,
  onQuickLog,
  viewSwitch,
}: DayScreenProps) {
  const { store, now } = useLog();
  const locale = store.locale;
  const nowDate = new Date(now);
  // The journal only changes when the log, the day or the minute does, not on every tick.
  // It is read at the moment of the change, not the minute's start, so a sleep or timer begun
  // seconds ago is already in the list instead of waiting for the next minute.
  const activeKey = dayKey(day);
  const minute = Math.floor(now / 60_000);
  const journal = useMemo(
    () => dayJournal(store.entries, parseDayKey(activeKey), new Date(now)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `now` is read when the log, the day or the minute changes
    [store.entries, activeKey, minute],
  );
  const routine = useMemo(
    () => dayRoutine(store.entries, parseDayKey(activeKey), new Date(now)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as the journal above
    [store.entries, activeKey, minute],
  );
  const state = nowState(store.entries, nowDate);
  const nextSleep = nextSleepOnDay(store.entries, store.baby.birthDate, store.routine, day, nowDate);
  const [chooserOpen, setChooserOpen] = useState(false);
  const heading = journalTitle(day, nowDate, locale);
  const lives = liveSessions(state, store.entries, nowDate, isSameDay(day, nowDate), locale);

  return (
    <div className={`naptap-journal${chooserOpen ? " is-open-sheet" : ""}`}>
      <DayHeader
        locale={locale}
        title={heading.title}
        isToday={heading.today}
        name={store.baby.name.trim()}
        initial={babyInitial(store.baby.name)}
        viewSwitch={viewSwitch}
        onAvatar={onAvatar}
      />

      <JournalWeek locale={locale} week={journal.week} activeKey={activeKey} onSelectDay={onSelectDay} />

      <DayRoutine key={activeKey} locale={locale} steps={routine} onEdit={onEdit} />

      <LiveCards locale={locale} lives={lives} onEdit={onEdit} onQuickLog={onQuickLog} />

      <JournalTrack
        locale={locale}
        journal={journal}
        nextSleep={nextSleep}
        entries={store.entries}
        eventTypes={store.eventTypes}
        activeKey={activeKey}
        now={now}
        onEdit={onEdit}
      />

      <AddSheet
        locale={locale}
        eventTypes={store.eventTypes}
        open={chooserOpen}
        setOpen={setChooserOpen}
        onOpenLogger={onOpenLogger}
      />
    </div>
  );
}
