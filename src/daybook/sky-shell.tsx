"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { startOfDay } from "../lib/time.ts";
import { AccountScreen } from "./account-screen";
import { BabyDialog } from "./baby-dialog";
import { CustomEventScreen } from "./custom-event-screen";
import { DiaScreen } from "./dia-screen";
import { EventTypeScreen } from "./event-type-screen";
import { skyAppearance } from "./appearance.ts";
import {
  applyQuickUndo,
  quickLog,
  type QuickAction,
  type QuickLogResult,
  type QuickUndo,
} from "./quick-log.ts";
import { InicioScreen } from "./inicio-screen";
import { InstantScreen } from "./instant-screen";
import { t } from "./i18n.ts";
import { SkyEditScreen } from "./sky-edit-screen";
import { SkyStatsScreen } from "./sky-stats-screen";
import { TimelineScreen } from "./timeline-screen";
import type { LoggerTarget } from "./sky-logger.ts";
import { useDaybook } from "./store.tsx";
import { medicineValueLabel, parseDayKey } from "./view.ts";

type Tab = "inicio" | "dia" | "timeline" | "statistics" | "account";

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
    showLegacyHint,
    store,
    now,
    dismissLegacyHint,
    commit,
  } = useDaybook();
  const locale = store.locale;
  const [tab, setTab] = useState<Tab>("inicio");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [logger, setLogger] = useState<LoggerTarget | null>(null);
  const [babyOpen, setBabyOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [pinnedDay, setPinnedDay] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pendingUndo, setPendingUndo] = useState<{
    undo: QuickUndo;
    detail: string | null;
  } | null>(null);

  useEffect(() => {
    document.documentElement.lang = locale;
    return () => {
      document.documentElement.lang = "en";
    };
  }, [locale]);

  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    };
  }, []);

  function dismissUndo() {
    setPendingUndo(null);
  }

  function showUndo(undo: QuickUndo, detail: string | null) {
    setPendingUndo({ undo, detail });
  }

  function changeTab(next: Tab) {
    dismissUndo();
    setTab(next);
  }

  function runQuickLog(action: QuickAction) {
    const nowDate = new Date(now);
    let undo: QuickUndo | null = null;
    let dose: QuickLogResult["dose"] = null;
    let openMedicineLogger = false;
    const ok = commit((state) => {
      const result = quickLog(state, action, nowDate);
      undo = result.undo;
      dose = result.dose;
      openMedicineLogger = result.openLogger === "medicine";
      return result.state;
    });
    if (openMedicineLogger) {
      dismissUndo();
      openLogger({ kind: "medicine", editId: null });
      return;
    }
    if (!ok) return;
    if (undo) {
      const written = dose as QuickLogResult["dose"];
      showUndo(
        undo,
        written
          ? `${written.name.trim()} ${medicineValueLabel(written.amount, written.unit, locale)}`.trim()
          : null,
      );
    } else {
      dismissUndo();
    }
  }

  function applyUndo() {
    if (!pendingUndo) return;
    const { undo } = pendingUndo;
    // Keep the toast up when the write fails, so the mis-tap can still be undone.
    if (commit((state) => applyQuickUndo(state, undo))) dismissUndo();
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
    // The undo only knows the entry as the tap left it. Once a form can change it, it
    // would delete or overwrite the edit.
    dismissUndo();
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

  function renderBody() {
    // Sleep and feed, new or existing, stay on the Sky form. Other new entries still
    // use the classic loggers below.
    if (logger?.kind === "sleep" || logger?.kind === "breast") {
      return (
        <SkyEditScreen entryId={logger.editId} kind={logger.kind} onClose={closeLogger} />
      );
    }
    if (logger && logger.kind !== "new-type" && logger.editId) {
      return <SkyEditScreen entryId={logger.editId} onClose={closeLogger} />;
    }
    if (logger?.kind === "medicine" || logger?.kind === "diaper" || logger?.kind === "health") {
      return (
        <InstantScreen
          kind={logger.kind}
          entryId={logger.editId ?? undefined}
          onClose={closeLogger}
        />
      );
    }
    if (logger?.kind === "custom") {
      return (
        <CustomEventScreen
          typeId={logger.typeId}
          entryId={logger.editId ?? undefined}
          onClose={closeLogger}
        />
      );
    }
    if (logger?.kind === "new-type") {
      return <EventTypeScreen onClose={closeLogger} />;
    }
    if (tab === "inicio") {
      return (
        <InicioScreen
          onSeeDay={() => {
            setSelectedDay(null);
            changeTab("dia");
          }}
          onOpenLogger={openLogger}
          onQuickLog={runQuickLog}
          onEdit={openEntry}
          onAvatar={() => setBabyOpen(true)}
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
        />
      );
    }
    if (tab === "timeline") {
      return (
        <TimelineScreen
          headingKey="nav.history"
          filter={filter}
          onFilter={setFilter}
          pinnedDay={pinnedDay}
          onPickDay={setPinnedDay}
        />
      );
    }
    if (tab === "statistics") {
      return <SkyStatsScreen />;
    }
    return <AccountScreen showSkyTheme />;
  }

  const dockInset = !logger && tab !== "inicio" && tab !== "dia";

  return (
    <main
      data-app="sky"
      className={`daybook sky relative mx-auto flex min-h-dvh w-full max-w-[560px] flex-1 flex-col sky-${sky}`}
    >
      {recovered ? (
        <p className="sky-muted px-4 pt-3 text-center text-xs">
          {t(locale, "notice.recovered")}
        </p>
      ) : null}
      {saveError ? (
        <p className="relative z-[60] px-4 pt-3 text-center text-xs text-destructive">
          {t(locale, "notice.saveFailed")}
        </p>
      ) : null}
      {showLegacyHint ? (
        <div
          className="border-b border-white/10 bg-black/20 px-4 py-3 text-center text-xs sky-muted"
          role="status"
        >
          <p>{t(locale, "notice.legacyHint")}</p>
          <p className="mt-1">
            <Link href="/legacy" className="underline underline-offset-2">
              {t(locale, "notice.legacyOpen")}
            </Link>
            <span aria-hidden="true"> · </span>
            <button
              type="button"
              className="underline underline-offset-2"
              onClick={dismissLegacyHint}
            >
              {t(locale, "notice.legacyDismiss")}
            </button>
          </p>
        </div>
      ) : null}

      <div
        className={`flex min-h-0 flex-1 flex-col overflow-hidden${dockInset ? " sky-dock-inset" : ""}`}
      >
        <div
          key={logger ? loggerKey(logger) : tab}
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

      {logger ? null : pendingUndo ? (
        <div className="sky-undo sky-glass" role="status" data-testid="sky-undo">
          <span>
            {t(locale, "notice.logged")}
            {pendingUndo.detail ? ` · ${pendingUndo.detail}` : ""}
          </span>
          <button
            type="button"
            className="min-h-[44px] shrink-0 underline underline-offset-2"
            onClick={applyUndo}
          >
            {t(locale, "notice.undo")}
          </button>
        </div>
      ) : null}

      {logger ? null : (
        <nav className="sky-nav">
          <button
            type="button"
            aria-current={tab === "inicio" ? "page" : undefined}
            onClick={() => changeTab("inicio")}
          >
            {t(locale, "nav.home")}
          </button>
          <button
            type="button"
            aria-current={tab === "dia" ? "page" : undefined}
            onClick={() => changeTab("dia")}
          >
            {t(locale, "day.strip")}
          </button>
          <button
            type="button"
            aria-current={tab === "timeline" ? "page" : undefined}
            onClick={() => changeTab("timeline")}
          >
            {t(locale, "nav.history")}
          </button>
          <button
            type="button"
            aria-current={tab === "statistics" ? "page" : undefined}
            onClick={() => changeTab("statistics")}
          >
            {t(locale, "nav.summary")}
          </button>
          <button
            type="button"
            aria-current={tab === "account" ? "page" : undefined}
            onClick={() => changeTab("account")}
          >
            {t(locale, "nav.account")}
          </button>
        </nav>
      )}

      <BabyDialog open={babyOpen} onClose={() => setBabyOpen(false)} />
    </main>
  );
}
