"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AccountScreen } from "./account-screen";
import { BabyDialog } from "./baby-dialog";
import { BreastScreen } from "./breast-screen";
import { CustomEventScreen } from "./custom-event-screen";
import { EventTypeScreen } from "./event-type-screen";
import { HomeScreen } from "./home-screen";
import { InstantScreen } from "./instant-screen";
import { t } from "./i18n.ts";
import { stopBreast, stopSleep } from "./log.ts";
import { SleepScreen } from "./sleep-screen";
import { TimelineScreen } from "./timeline-screen";
import type { ActivityKind } from "./types.ts";
import { useDaybook } from "./store.tsx";

type Tab = "home" | "timeline" | "account";

type LoggerTarget =
  | { kind: ActivityKind; editId: string | null }
  | { kind: "custom"; typeId: string; editId: string | null }
  | { kind: "new-type" };

function loggerKey(logger: LoggerTarget): string {
  if (logger.kind === "new-type") return "new-type";
  if (logger.kind === "custom") return `custom-${logger.typeId}-${logger.editId ?? "new"}`;
  return `logger-${logger.kind}-${logger.editId ?? "new"}`;
}

export function DaybookShell() {
  const {
    ready,
    recovered,
    saveError,
    showLegacyHint,
    store,
    now,
    commit,
    dismissLegacyHint,
  } = useDaybook();
  const locale = store.locale;
  const [tab, setTab] = useState<Tab>("home");
  const [logger, setLogger] = useState<LoggerTarget | null>(null);
  const [babyOpen, setBabyOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [pinnedDay, setPinnedDay] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  function clearCloseTimer() {
    if (closeTimer.current === null) return;
    clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  if (!ready) {
    return (
      <main className="daybook relative mx-auto flex min-h-dvh w-full max-w-[560px] flex-1 flex-col" />
    );
  }

  const nowDate = new Date(now);
  function onStopSleep(id: string) {
    commit((state) => stopSleep(state, id, nowDate));
  }

  function onStopBreast(id: string) {
    commit((state) => stopBreast(state, id, nowDate));
  }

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

  function openKind(kind: ActivityKind) {
    openLogger({ kind, editId: null });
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
    if (logger?.kind === "sleep") {
      return <SleepScreen entryId={logger.editId ?? undefined} onClose={closeLogger} />;
    }
    if (logger?.kind === "breast") {
      return <BreastScreen entryId={logger.editId ?? undefined} onClose={closeLogger} />;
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
    if (tab === "home") {
      return (
        <HomeScreen
          onOpen={openKind}
          onEdit={openEntry}
          onStopSleep={onStopSleep}
          onStopBreast={onStopBreast}
          onAvatar={() => setBabyOpen(true)}
          onEditBirth={() => setBabyOpen(true)}
          onAddType={() => openLogger({ kind: "new-type" })}
          onOpenCustom={(typeId) => openLogger({ kind: "custom", typeId, editId: null })}
        />
      );
    }
    if (tab === "timeline") {
      return (
        <TimelineScreen
          filter={filter}
          onFilter={setFilter}
          pinnedDay={pinnedDay}
          onPickDay={setPinnedDay}
        />
      );
    }
    return <AccountScreen />;
  }

  return (
    <main
      data-app="daybook"
      className="daybook relative mx-auto flex min-h-dvh w-full max-w-[560px] flex-1 flex-col"
    >
      {recovered ? (
        <p className="px-4 pt-3 text-center text-xs text-muted-foreground">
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
          className="border-b border-border bg-muted/40 px-4 py-3 text-center text-xs text-muted-foreground"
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

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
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

      {logger ? null : (
      <nav className="flex shrink-0 border-t bg-background">
        <button
          type="button"
          className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] transition-colors duration-200 ${
            tab === "home" && !logger ? "text-foreground" : "text-muted-foreground"
          }`}
          onClick={() => setTab("home")}
        >
          {t(locale, "nav.home")}
        </button>
        <button
          type="button"
          className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] transition-colors duration-200 ${
            tab === "timeline" && !logger ? "text-foreground" : "text-muted-foreground"
          }`}
          onClick={() => setTab("timeline")}
        >
          {t(locale, "nav.timeline")}
        </button>
        <button
          type="button"
          className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] transition-colors duration-200 ${
            tab === "account" && !logger ? "text-foreground" : "text-muted-foreground"
          }`}
          onClick={() => setTab("account")}
        >
          {t(locale, "nav.account")}
        </button>
      </nav>
      )}

      <BabyDialog open={babyOpen} onClose={() => setBabyOpen(false)} />
    </main>
  );
}
