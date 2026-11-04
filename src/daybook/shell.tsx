"use client";

import { CalendarDays, Home, User } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { startOfDay } from "@/lib/time.ts";
import { skyAppearance } from "@/daybook/domain/appearance.ts";
import { quickLog, type QuickAction, type QuickLogResult } from "@/daybook/domain/quick-log.ts";
import { InicioScreen } from "@/daybook/today/today-screen";
import { t } from "./i18n.ts";
import { SkyDiaSwitch, type DiaView } from "@/daybook/day/view-switch";
import type { LoggerTarget } from "@/daybook/logger/logger-target.ts";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { parseDayKey } from "@/daybook/domain/view.ts";
import { LogMotionRoot } from "@/motion/root.tsx";

// Only Início paints on arrival, so every other screen is its own chunk, fetched once the
// browser is idle (below) and not evaluated before the first paint.
const loaders = {
  account: () => import("@/daybook/account/account-screen").then((m) => m.AccountScreen),
  dia: () => import("@/daybook/day/day-screen").then((m) => m.DiaScreen),
  edit: () => import("@/daybook/logger/edit-entry-screen").then((m) => m.SkyEditScreen),
  eventType: () => import("@/daybook/event-type/event-type-screen").then((m) => m.SkyEventTypeScreen),
  new: () => import("@/daybook/logger/new-entry-screen").then((m) => m.SkyNewScreen),
  timeline: () => import("@/daybook/day/timeline-screen").then((m) => m.SkyTimelineScreen),
  baby: () => import("@/daybook/account/baby-sheet").then((m) => m.SkyBabyDialog),
};
const AccountScreen = dynamic(loaders.account);
const DiaScreen = dynamic(loaders.dia);
const SkyEditScreen = dynamic(loaders.edit);
const SkyEventTypeScreen = dynamic(loaders.eventType);
const SkyNewScreen = dynamic(loaders.new);
const SkyTimelineScreen = dynamic(loaders.timeline);
const SkyBabyDialog = dynamic(loaders.baby);

// Hoje, Dia and Conta. The week list lives inside Dia.
type Tab = "inicio" | "dia" | "account";

function loggerKey(logger: LoggerTarget): string {
  if (logger.kind === "new-type") return "new-type";
  if (logger.kind === "custom") return `custom-${logger.typeId}-${logger.editId ?? "new"}`;
  return `logger-${logger.kind}-${logger.editId ?? "new"}`;
}

export function SkyShell() {
  const {
    ready,
    recovered,
    saveError,
    store,
    now,
    commit,
    readNow,
  } = useDaybook();
  const locale = store.locale;
  const [tab, setTab] = useState<Tab>("inicio");
  const [diaView, setDiaView] = useState<DiaView>("day");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [logger, setLogger] = useState<LoggerTarget | null>(null);
  const [babyOpen, setBabyOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [pinnedDay, setPinnedDay] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.documentElement.lang = locale;
    return () => {
      document.documentElement.lang = "en";
    };
  }, [locale]);

  // A tap on a circle, a row or a tab should never wait for a download.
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
    // The real clock, not the shown second: see `readNow`.
    const nowDate = new Date(readNow ? readNow() : now);
    const opened: { kind: QuickLogResult["openLogger"] } = { kind: null };
    commit((state) => {
      const result = quickLog(state, action, nowDate);
      opened.kind = result.openLogger;
      return result.state;
    });
    if (opened.kind) openLogger({ kind: opened.kind, editId: null });
  }

  function clearCloseTimer() {
    if (closeTimer.current === null) return;
    clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  if (!ready) {
    return <main className="sky daybook relative mx-auto flex min-h-dvh w-full max-w-[560px] flex-1 flex-col" />;
  }

  const nowDate = new Date(now);
  const todayStart = startOfDay(nowDate);
  const diaDay = selectedDay ? parseDayKey(selectedDay) : todayStart;
  const sky = skyAppearance(nowDate, store.skyTheme);

  function closeLogger() {
    if (!logger || closing) return;
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setLogger(null);
      setClosing(false);
    }, 200);
  }

  function openLogger(next: LoggerTarget) {
    clearCloseTimer();
    setClosing(false);
    setLogger(next);
  }

  function openEntry(id: string) {
    const entry = store.entries.find((item) => item.id === id);
    if (!entry) return;
    if (entry.kind === "custom") {
      openLogger({ kind: "custom", typeId: entry.typeId, editId: entry.id });
      return;
    }
    openLogger({ kind: entry.kind, editId: entry.id });
  }

  const viewSwitch = <SkyDiaSwitch locale={locale} view={diaView} onView={setDiaView} />;

  function renderBody() {
    // Every entry, existing or new, and defining a new event type, is a Sky page.
    if (logger?.kind === "new-type") {
      return <SkyEventTypeScreen onClose={closeLogger} />;
    }
    if (logger?.editId) {
      return <SkyEditScreen entryId={logger.editId} onClose={closeLogger} />;
    }
    if (logger) {
      return <SkyNewScreen target={logger} onClose={closeLogger} />;
    }
    if (tab === "inicio") {
      return (
        <InicioScreen
          onSeeDay={() => {
            setSelectedDay(null);
            setDiaView("day");
            changeTab("dia");
          }}
          onOpenLogger={openLogger}
          onQuickLog={runQuickLog}
          onEdit={openEntry}
          onAvatar={() => setBabyOpen(true)}
        />
      );
    }
    if (tab === "dia" && diaView === "week") {
      return (
        <SkyTimelineScreen
          filter={filter}
          onFilter={setFilter}
          pinnedDay={pinnedDay}
          onPickDay={setPinnedDay}
          viewSwitch={viewSwitch}
        />
      );
    }
    if (tab === "dia") {
      return (
        <DiaScreen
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
    return <AccountScreen onOpenBaby={() => setBabyOpen(true)} />;
  }

  // The day journal clears the tab bar inside its own layout (.sky-tl), because its + sheet has
  // to reach the screen edge.
  const dockInset = !logger && tab !== "inicio" && !(tab === "dia" && diaView === "day");

  return (
    <LogMotionRoot night={sky === "night"}>
    <main
      data-app="sky"
      ref={mainRef}
      className={`daybook sky relative mx-auto flex min-h-dvh w-full max-w-[560px] flex-1 flex-col sky-${sky}`}
    >
      {recovered ? (
        <p className="sky-muted px-4 pt-3 text-center text-sm">
          {t(locale, "notice.recovered")}
        </p>
      ) : null}
      {saveError ? (
        <p className="sky-save-alert" role="alert">
          {t(locale, "notice.saveFailed")}
        </p>
      ) : null}

      <div
        className={`flex min-h-0 flex-1 flex-col overflow-hidden${
          dockInset ? " sky-dock-inset" : ""
        }`}
      >
        <div
          key={logger ? loggerKey(logger) : `${tab}-${tab === "dia" ? diaView : ""}`}
          className={`flex min-h-0 flex-1 flex-col ${
            closing
              ? "daybook-sheet-out pointer-events-none"
              : logger
                ? "daybook-sheet-in"
                : "daybook-fade-in"
          }`}
        >
          {renderBody()}
        </div>
      </div>

      {logger ? null : (
        <nav className="sky-nav" aria-label={t(locale, "nav.label")}>
          <button
            type="button"
            aria-current={tab === "inicio" ? "page" : undefined}
            onClick={() => changeTab("inicio")}
          >
            <Home aria-hidden="true" />
            {t(locale, "nav.today")}
          </button>
          <button
            type="button"
            aria-current={tab === "dia" ? "page" : undefined}
            onClick={() => changeTab("dia")}
          >
            <CalendarDays aria-hidden="true" />
            {t(locale, "day.strip")}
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

      <SkyBabyDialog open={babyOpen} onClose={() => setBabyOpen(false)} container={mainRef} />
    </main>
    </LogMotionRoot>
  );
}
