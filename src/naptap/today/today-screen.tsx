"use client";

import { useMemo, useState } from "react";
import { startOfDay } from "@/naptap/domain/time.ts";
import { babyInitial } from "@/naptap/domain/baby-initial.ts";
import { dayJournal } from "@/naptap/domain/journal-layout.ts";
import { openBreast } from "@/naptap/domain/log/breast.ts";
import { runningTimer } from "@/naptap/domain/log/custom.ts";
import { openSleep } from "@/naptap/domain/log/sleep.ts";
import { isAsleep, nowState } from "@/naptap/domain/now-state.ts";
import { nextBreastSide } from "@/naptap/domain/next-side.ts";
import {
  hasCustomEntryAtOrBefore,
  latestHealthAtOrBefore,
  latestMedicineAtOrBefore,
  type QuickAction,
} from "@/naptap/domain/quick-log.ts";
import type { LoggerRoute } from "@/naptap/logger/logger-route.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import type { EventType } from "@/naptap/domain/types.ts";
import { ageLineLong, homeRows, lastCustomAgo, lastRunLabel } from "@/naptap/domain/view.ts";
import { nextSleep, wakeBandMinutes, wakeWindowHint } from "@/naptap/domain/wake-window.ts";
import { bedtime } from "@/naptap/domain/bedtime.ts";
import { dayPlan, type DaySimulation } from "@/naptap/domain/day-plan.ts";
import { routineFor } from "@/naptap/domain/routine.ts";
import { napAllowance, napTotal } from "@/naptap/domain/nap-total.ts";
import { dueReminderItems, orbReminderStates } from "@/naptap/reminders/reminder-view.ts";
import { AddSheet } from "@/naptap/ui/add-sheet.tsx";
import { useDismissedReminders } from "@/reminders/dismissed.ts";
import { remindersEnabled } from "@/reminders/flag.ts";
import { useRemindersState } from "@/reminders/reminders-context.tsx";
import { BreastPanel } from "./breast-panel.tsx";
import { CurrentState } from "./current-state.tsx";
import { CustomPanel } from "./custom-panel.tsx";
import { DueRemindersCard } from "./due-reminders-card.tsx";
import { DiaperPanel, HealthPanel, MedicinePanel } from "./instant-panels.tsx";
import { nextSleepLine } from "./labels.ts";
import { orbTimes } from "./orb-times.ts";
import { QuickOrbs } from "./quick-orbs.tsx";
import { RecentList } from "./recent-list.tsx";
import { recentItems, type RecentItem } from "./recent-items.ts";
import { SleepCards } from "./sleep-cards.tsx";
import { SleepPanel } from "./sleep-panel.tsx";
import { StarField } from "./star-field.tsx";
import { TodayHeader } from "./today-header.tsx";
import { TodayPlan } from "./today-plan.tsx";
import { useQuickPanels } from "./use-quick-panels.ts";

type TodayScreenProps = {
  onSeeDay: () => void;
  onOpenLogger: (target: LoggerRoute) => void;
  onQuickLog: (action: QuickAction) => void;
  onEdit: (id: string) => void;
  onAvatar: () => void;
  /** The day being tried out on Plano de hoje. The rest of Hoje reads the log alone. */
  simulation: DaySimulation | null;
  onSimulate: (change: (current: DaySimulation | null) => DaySimulation | null) => void;
};

export function TodayScreen({
  onSeeDay,
  onOpenLogger,
  onQuickLog,
  onEdit,
  onAvatar,
  simulation,
  onSimulate,
}: TodayScreenProps) {
  const { store, now, readNow } = useLog();
  const reminders = useRemindersState();
  const locale = store.locale;
  const remindersFeature = remindersEnabled();
  const remindersOn = remindersFeature && reminders?.status === "on";
  const [dismissed, dismissReminder] = useDismissedReminders();
  // `now` is up to a second old. A sleep or timer stamped after that tick would start in the
  // screen's future and be left out of the list, the hero and the orbs until the next tick (the
  // list, until the next minute), so the whole screen reads the clock itself.
  const nowDate = new Date(Math.max(now, readNow()));
  const today = startOfDay(nowDate);
  // The journal only changes when the log or the minute does, not on every one-second tick.
  const minute = Math.floor(nowDate.getTime() / 60_000);
  const reminded = useMemo(
    () => orbReminderStates(store.reminders, store.entries, nowDate, remindersOn),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- due state flips on the minute, not every second
    [store.reminders, store.entries, remindersOn, minute],
  );
  const dueReminders = useMemo(
    () => dueReminderItems(store.reminders, store.entries, store.eventTypes, nowDate, locale, remindersOn, dismissed),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- due list flips on the minute, not every second
    [store.reminders, store.entries, store.eventTypes, locale, remindersOn, dismissed, minute],
  );
  const journal = useMemo(
    () => dayJournal(store.entries, startOfDay(nowDate), nowDate),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the clock is read when the log or the minute changes
    [store.entries, minute],
  );
  const state = nowState(store.entries, nowDate);
  const hint = wakeWindowHint(store.entries, store.baby.birthDate, nowDate, store.routine);
  const awake = hint.kind === "hint" && state.kind === "awake";
  const wakeBand = awake ? wakeBandMinutes(Date.parse(state.since), hint, today.getTime()) : null;
  const naps = napTotal(store.entries, today, nowDate);
  const routine = routineFor(store.baby.birthDate, store.routine, nowDate);
  const plan = routine ? dayPlan(store.entries, routine, nowDate) : null;
  // Null while there is a plan, which holds both cards' figures.
  const night = bedtime(store.entries, plan, nowDate);
  const priorMedicine = latestMedicineAtOrBefore(store, nowDate);
  const priorHealth = latestHealthAtOrBefore(store, nowDate);
  const opensForm = (type: EventType) =>
    !type.timed && !hasCustomEntryAtOrBefore(store, type.id, nowDate);
  const [addOpen, setAddOpen] = useState(false);
  const panels = useQuickPanels({
    onQuickLog,
    onOpenLogger,
    hasPriorMedicine: priorMedicine !== null,
    hasPriorHealth: priorHealth !== null,
    opensForm,
    covered: addOpen,
  });
  const { openPanel, panelIds } = panels;

  const asleep = isAsleep(state);
  const feeding = state.kind === "feeding";
  const customType = store.eventTypes.find((type) => type.id === panels.customTypeId) ?? null;
  const rowValues = new Map(
    homeRows(store.entries, today, nowDate, locale, store.eventTypes).map((row) => [
      row.id,
      row.valueLabel,
    ]),
  );
  const recent = recentItems(store, journal, today, nowDate, locale, rowValues);

  function stopTimer(stop: Pick<NonNullable<RecentItem["stop"]>, "action" | "orb">) {
    panels.flashConfirm(stop.orb);
    onQuickLog(stop.action);
  }

  return (
    <div className={`naptap-home${addOpen ? " is-open-sheet" : ""}`}>
      <StarField />

      <TodayHeader
        locale={locale}
        name={store.baby.name.trim()}
        ageLine={ageLineLong(store.baby, nowDate, locale)}
        initial={babyInitial(store.baby.name)}
        onAvatar={onAvatar}
        onReminders={remindersFeature ? () => onOpenLogger({ mode: "reminders" }) : undefined}
      />

      <div className="naptap-scroll">
        <CurrentState
          locale={locale}
          journal={journal}
          eventTypes={store.eventTypes}
          hint={hint}
          wakeBand={wakeBand}
          nextSleep={nextSleepLine(awake ? nextSleep(Date.parse(state.since), hint) : null, plan)}
          state={state}
          cards={
            night === null ? null : (
              <SleepCards
                locale={locale}
                napTotal={naps}
                allowance={napAllowance(naps.ms, store.baby.birthDate, store.routine, nowDate)}
                bedtime={night}
              />
            )
          }
        />

        <section>
          <QuickOrbs
            locale={locale}
            eventTypes={store.eventTypes}
            asleep={asleep}
            feeding={feeding}
            openPanel={openPanel}
            customTypeId={customType?.id ?? null}
            panelIds={panelIds}
            confirmKey={panels.confirmKey}
            reminded={reminded}
            times={orbTimes(store.entries, nowDate, locale)}
            hasPriorMedicine={priorMedicine !== null}
            hasPriorHealth={priorHealth !== null}
            isTimerRunning={(typeId) => runningTimer(store, typeId) !== null}
            opensForm={opensForm}
            onTogglePanel={panels.togglePanel}
            onMedicine={panels.toggleMedicinePanel}
            onHealth={panels.toggleHealthPanel}
            onCustom={panels.toggleCustomPanel}
            onNewType={() => onOpenLogger({ mode: "new-type" })}
          />

          {openPanel === "sleep" ? (
            <SleepPanel
              id={panelIds.sleep}
              locale={locale}
              now={nowDate}
              asleep={asleep}
              runningSleep={openSleep(store)}
              // Awake, the state card above already reads "Acordado há …": the same figure twice.
              lastSleep={state.kind === "awake" ? null : lastRunLabel(store.entries, "sleep", nowDate, locale)}
              onTimer={panels.timerFromPanel}
              onOpenLogger={panels.openLoggerFromPanel}
            />
          ) : null}
          {customType ? (
            <CustomPanel
              id={panelIds.custom}
              locale={locale}
              type={customType}
              running={customType.timed ? runningTimer(store, customType.id) : null}
              last={lastCustomAgo(store.entries, customType.id, nowDate, locale)}
              onTimer={panels.timerFromPanel}
              onRepeat={panels.logCustomRepeat}
              onOpenLogger={panels.openLoggerFromPanel}
            />
          ) : null}
          {openPanel === "breast" ? (
            <BreastPanel
              id={panelIds.breast}
              locale={locale}
              feeding={feeding}
              feedSide={state.kind === "feeding" && state.feed.phase === "running" ? state.feed.side : null}
              openFeed={feeding ? openBreast(store) : null}
              nextSide={nextBreastSide(store.entries) ?? "left"}
              lastFeed={lastRunLabel(store.entries, "breast", nowDate, locale)}
              onTimer={panels.timerFromPanel}
              onOpenLogger={panels.openLoggerFromPanel}
            />
          ) : null}
          {openPanel === "diaper" ? (
            <DiaperPanel
              id={panelIds.diaper}
              locale={locale}
              onLog={panels.logDiaper}
              onOpenLogger={panels.openLoggerFromPanel}
            />
          ) : null}
          {openPanel === "medicine" && priorMedicine ? (
            <MedicinePanel
              id={panelIds.medicine}
              locale={locale}
              now={now}
              prior={priorMedicine}
              onRepeat={panels.logMedicineRepeat}
              onOpenLogger={panels.openLoggerFromPanel}
            />
          ) : null}
          {openPanel === "health" && priorHealth ? (
            <HealthPanel
              id={panelIds.health}
              locale={locale}
              now={now}
              prior={priorHealth}
              onRepeat={panels.logHealthRepeat}
              onOpenLogger={panels.openLoggerFromPanel}
            />
          ) : null}
        </section>

        <DueRemindersCard
          locale={locale}
          items={dueReminders}
          onOpen={(target) => onOpenLogger({ mode: "reminders", target })}
          onDismiss={dismissReminder}
        />

        {routine ? (
          <TodayPlan
            entries={store.entries}
            routine={routine}
            simulation={simulation}
            now={nowDate}
            locale={locale}
            onSimulate={onSimulate}
            onEdit={onEdit}
            onWake={() => stopTimer({ action: { type: "stop-sleep" }, orb: "sleep" })}
          />
        ) : null}

        <RecentList
          locale={locale}
          items={recent}
          onEdit={onEdit}
          onStop={stopTimer}
          onSeeDay={onSeeDay}
        />
      </div>

      <AddSheet
        locale={locale}
        eventTypes={store.eventTypes}
        open={addOpen}
        setOpen={setAddOpen}
        onOpenLogger={onOpenLogger}
      />
    </div>
  );
}
