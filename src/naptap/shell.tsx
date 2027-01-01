"use client";

import { CalendarDays, Home, Moon, User } from "lucide-react";
import { dayKey, startOfDay } from "@/naptap/domain/time.ts";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { skyAppearance } from "@/naptap/domain/appearance.ts";
import type { DaySimulation } from "@/naptap/domain/day-plan.ts";
import { quickLog, type QuickAction, type QuickLogResult } from "@/naptap/domain/quick-log.ts";
import { TodayScreen } from "@/naptap/today/today-screen";
import { t } from "./i18n.ts";
import { DayViewSwitch, type DayView } from "@/naptap/day/view-switch";
import { newOrEdit, routeKey, type LoggerRoute } from "@/naptap/logger/logger-route.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { FlipTapScope } from "@/naptap/ui/flip-tap.tsx";
import { parseDayKey } from "@/naptap/domain/view.ts";
import { LogMotionRoot } from "@/motion/root.tsx";
import { SHEET_EXIT_MS } from "@/motion/timing.ts";
import { useCloudCopyState } from "@/backup/cloud-copy-context.ts";
import { useRemindersState } from "@/reminders/reminders-context.tsx";
import { useAssistantInboxState } from "@/inbox/assistant-inbox.tsx";
import { holdsAbove, nothingToLose } from "@/version/version.ts";
import { useNewVersion } from "@/version/use-new-version.ts";

// Only Início paints on arrival, so every other screen is its own chunk, fetched once the
// browser is idle (below) and not evaluated before the first paint.
const loaders = {
  account: () => import("@/naptap/account/account-screen").then((m) => m.AccountScreen),
  dia: () => import("@/naptap/day/day-screen").then((m) => m.DayScreen),
  edit: () => import("@/naptap/logger/edit-entry-screen").then((m) => m.EditEntryScreen),
  eventType: () => import("@/naptap/event-type/event-type-screen").then((m) => m.EventTypeScreen),
  new: () => import("@/naptap/logger/new-entry-screen").then((m) => m.NewEntryScreen),
  timeline: () => import("@/naptap/day/timeline-screen").then((m) => m.TimelineScreen),
  baby: () => import("@/naptap/account/baby-sheet").then((m) => m.BabySheet),
  routine: () => import("@/naptap/routine/routine-screen").then((m) => m.RoutineScreen),
  reminders: () => import("@/naptap/reminders/reminders-screen").then((m) => m.RemindersScreen),
};
const AccountScreen = dynamic(loaders.account);
const DayScreen = dynamic(loaders.dia);
const EditEntryScreen = dynamic(loaders.edit);
const EventTypeScreen = dynamic(loaders.eventType);
const NewEntryScreen = dynamic(loaders.new);
const TimelineScreen = dynamic(loaders.timeline);
const BabySheet = dynamic(loaders.baby);
const RoutineScreen = dynamic(loaders.routine);
const RemindersScreen = dynamic(loaders.reminders);

// Hoje, Dia, Rotina and Conta. The week list lives inside Dia.
type Tab = "today" | "day" | "routine" | "account";

/** The logger sheet over the tabs. `closing` holds the route while the sheet animates out. */
type Sheet = { phase: "closed" } | { phase: "open" | "closing"; route: LoggerRoute };

export function AppShell() {
  const {
    ready,
    recovered,
    saveError,
    store,
    now,
    commit,
  } = useLog();
  const locale = store.locale;
  const [tab, setTab] = useState<Tab>("today");
  const [dayView, setDayView] = useState<DayView>("day");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>({ phase: "closed" });
  const [babyOpen, setBabyOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  // Held here, over the tabs and the logger, so that leaving Hoje does not lose the day being tried.
  const [simulation, setSimulation] = useState<DaySimulation | null>(null);
  const [pinnedDay, setPinnedDay] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const assistant = useAssistantInboxState();
  const cloud = useCloudCopyState();
  const reminders = useRemindersState();

  useNewVersion(
    nothingToLose({
      tab,
      today: dayKey(new Date(now)),
      dayView,
      dayPicked: { day: selectedDay, week: pinnedDay },
      dayTried: simulation?.day ?? null,
      formOpen: sheet.phase !== "closed" || babyOpen,
      saveError,
      recovered,
      heldAbove: holdsAbove({ assistant, cloud, reminders }),
    }),
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    return () => {
      document.documentElement.lang = "en";
    };
  }, [locale]);

  // A tap on a tile, a row or a tab should never wait for a download.
  useEffect(() => {
    const preload = () => Object.values(loaders).forEach((load) => void load());
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(preload, { timeout: 4000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(preload, 2000);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    };
  }, []);

  // Leaving Dia lets go of the day being read: coming back opens on today.
  function changeTab(next: Tab) {
    if (next !== tab) setSelectedDay(null);
    setTab(next);
  }

  function runQuickLog(action: QuickAction) {
    const opened: { kind: QuickLogResult["openLogger"] } = { kind: null };
    commit((state, at) => {
      const result = quickLog(state, action, at);
      opened.kind = result.openLogger;
      return result.change;
    });
    if (opened.kind) openLogger(newOrEdit({ kind: opened.kind }));
  }

  function clearCloseTimer() {
    if (closeTimer.current === null) return;
    clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  if (!ready) {
    return <main className="sky naptap relative mx-auto flex min-h-dvh w-full max-w-[560px] flex-1 flex-col" />;
  }

  const logger = sheet.phase === "closed" ? null : sheet.route;
  const nowDate = new Date(now);
  const todayStart = startOfDay(nowDate);
  const diaDay = selectedDay ? parseDayKey(selectedDay) : todayStart;
  const sky = skyAppearance(nowDate, store.skyTheme);

  function closeLogger() {
    if (sheet.phase !== "open") return;
    setSheet({ phase: "closing", route: sheet.route });
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setSheet({ phase: "closed" });
    }, SHEET_EXIT_MS);
  }

  function openLogger(route: LoggerRoute) {
    clearCloseTimer();
    setSheet({ phase: "open", route });
  }

  function openEntry(id: string) {
    if (store.entries.some((item) => item.id === id)) openLogger({ mode: "edit", entryId: id });
  }

  const viewSwitch = <DayViewSwitch locale={locale} view={dayView} onView={setDayView} />;

  function renderBody() {
    // Every entry, existing or new, and defining a new event type, is a logger page.
    if (logger) {
      switch (logger.mode) {
        case "new-type":
          return <EventTypeScreen onClose={closeLogger} />;
        case "reminders":
          return <RemindersScreen initialTarget={logger.target ?? null} onClose={closeLogger} />;
        case "edit":
          return <EditEntryScreen entryId={logger.entryId} onClose={closeLogger} />;
        case "new":
          return <NewEntryScreen target={logger.what} onClose={closeLogger} />;
      }
    }
    if (tab === "today") {
      return (
        <TodayScreen
          onSeeDay={() => {
            setSelectedDay(null);
            setDayView("day");
            changeTab("day");
          }}
          onOpenLogger={openLogger}
          onQuickLog={runQuickLog}
          onEdit={openEntry}
          onAvatar={() => setBabyOpen(true)}
          simulation={simulation}
          onSimulate={setSimulation}
        />
      );
    }
    if (tab === "day" && dayView === "week") {
      return (
        <TimelineScreen
          filter={filter}
          onFilter={setFilter}
          pinnedDay={pinnedDay}
          onPickDay={setPinnedDay}
          viewSwitch={viewSwitch}
        />
      );
    }
    if (tab === "day") {
      return (
        <DayScreen
          day={diaDay}
          onEdit={openEntry}
          onOpenLogger={openLogger}
          onAvatar={() => setBabyOpen(true)}
          onSelectDay={setSelectedDay}
          onQuickLog={runQuickLog}
          viewSwitch={viewSwitch}
        />
      );
    }
    if (tab === "routine") {
      return (
        <RoutineScreen onOpenBaby={() => setBabyOpen(true)} container={mainRef} />
      );
    }
    return <AccountScreen onOpenBaby={() => setBabyOpen(true)} />;
  }

  // The day journal clears the tab bar inside its own layout (.naptap-timeline), because its + sheet has
  // to reach the screen edge.
  const dockInset = !logger && tab !== "today" && !(tab === "day" && dayView === "day");

  return (
    <LogMotionRoot night={sky === "night"}>
    <main
      data-app="sky"
      ref={mainRef}
      className={`naptap sky relative mx-auto flex min-h-dvh w-full max-w-[560px] flex-1 flex-col sky-${sky}`}
    >
      {recovered ? (
        <p className="naptap-muted naptap-recovered">
          {t(locale, "notice.recovered")}
        </p>
      ) : null}
      {saveError ? (
        <p className="naptap-save-alert" role="alert">
          {t(locale, "notice.saveFailed")}
        </p>
      ) : null}

      <div
        className={`flex min-h-0 flex-1 flex-col overflow-hidden${
          dockInset ? " naptap-dock-inset" : ""
        }`}
      >
        <div
          key={logger ? routeKey(logger) : `${tab}-${tab === "day" ? dayView : ""}`}
          className={`flex min-h-0 flex-1 flex-col ${
            sheet.phase === "closing"
              ? "naptap-sheet-out pointer-events-none"
              : logger
                ? "naptap-sheet-in"
                : "naptap-fade-in"
          }`}
        >
          <FlipTapScope>{renderBody()}</FlipTapScope>
        </div>
      </div>

      {logger ? null : (
        <nav className="naptap-nav" aria-label={t(locale, "nav.label")}>
          <button
            type="button"
            aria-current={tab === "today" ? "page" : undefined}
            onClick={() => changeTab("today")}
          >
            <Home aria-hidden="true" />
            {t(locale, "nav.today")}
          </button>
          <button
            type="button"
            aria-current={tab === "day" ? "page" : undefined}
            onClick={() => changeTab("day")}
          >
            <CalendarDays aria-hidden="true" />
            {t(locale, "day.strip")}
          </button>
          <button
            type="button"
            aria-current={tab === "routine" ? "page" : undefined}
            onClick={() => changeTab("routine")}
          >
            <Moon aria-hidden="true" />
            {t(locale, "nav.routine")}
          </button>
          <button
            type="button"
            aria-current={tab === "account" ? "page" : undefined}
            onClick={() => changeTab("account")}
          >
            <User aria-hidden="true" />
            {t(locale, "nav.account")}
          </button>
        </nav>
      )}

      <BabySheet open={babyOpen} onClose={() => setBabyOpen(false)} container={mainRef} />
    </main>
    </LogMotionRoot>
  );
}
