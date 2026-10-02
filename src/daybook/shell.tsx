"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AccountScreen } from "./account-screen";
import { BabyDialog } from "./baby-dialog";
import { BreastScreen } from "./breast-screen";
import { HomeScreen } from "./home-screen";
import { InstantScreen } from "./instant-screen";
import { t } from "./i18n.ts";
import { openBreast, pauseBreast, startSide } from "./log.ts";
import { SleepScreen } from "./sleep-screen";
import { TimelineScreen } from "./timeline-screen";
import type { ActivityKind } from "./types.ts";
import { useDaybook } from "./store.tsx";

type Tab = "home" | "timeline" | "account";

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
  const [logger, setLogger] = useState<ActivityKind | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [babyOpen, setBabyOpen] = useState(false);
  const [filter, setFilter] = useState<ActivityKind | "all">("all");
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
  const breast = openBreast(store);

  function onPauseBreast() {
    if (!breast) return;
    commit((state) => pauseBreast(state, breast.id, nowDate));
  }

  function onResumeBreast(side: "left" | "right") {
    commit((state) => startSide(state, side, nowDate));
  }

  function closeLogger() {
    if (!logger || closing) return;
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setLogger(null);
      setEditId(null);
      setClosing(false);
    }, 200);
  }

  function openKind(kind: ActivityKind) {
    clearCloseTimer();
    setClosing(false);
    setEditId(null);
    setLogger(kind);
  }

  function openEntry(id: string) {
    const entry = store.entries.find((item) => item.id === id);
    if (!entry) return;
    clearCloseTimer();
    setClosing(false);
    setEditId(id);
    setLogger(entry.kind);
  }

  function renderBody() {
    if (logger === "sleep") {
      return <SleepScreen entryId={editId ?? undefined} onClose={closeLogger} />;
    }
    if (logger === "breast") {
      return <BreastScreen entryId={editId ?? undefined} onClose={closeLogger} />;
    }
    if (logger === "medicine" || logger === "diaper" || logger === "health") {
      return (
        <InstantScreen
          kind={logger}
          entryId={editId ?? undefined}
          onClose={closeLogger}
        />
      );
    }
    if (tab === "home") {
      return (
        <HomeScreen
          onOpen={openKind}
          onEdit={openEntry}
          onPauseBreast={onPauseBreast}
          onResumeBreast={onResumeBreast}
          onAvatar={() => setBabyOpen(true)}
          onEditBirth={() => setBabyOpen(true)}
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
        <p className="px-4 pt-3 text-center text-xs text-destructive">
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
          key={logger ? `logger-${logger}-${editId ?? "new"}` : tab}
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
          className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] text-muted-foreground transition-colors duration-200"
          data-inert="true"
        >
          {t(locale, "nav.statistics")}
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
          className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] text-muted-foreground transition-colors duration-200"
          data-inert="true"
        >
          {t(locale, "nav.development")}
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
