"use client";

import { useEffect, useState } from "react";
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
  const { ready, recovered, saveError, store, now, commit } = useDaybook();
  const locale = store.locale;
  const [tab, setTab] = useState<Tab>("home");
  const [logger, setLogger] = useState<ActivityKind | null>(null);
  const [babyOpen, setBabyOpen] = useState(false);
  const [filter, setFilter] = useState<ActivityKind | "all">("all");
  const [pinnedDay, setPinnedDay] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = locale;
    return () => {
      document.documentElement.lang = "en";
    };
  }, [locale]);

  if (!ready) {
    return (
      <main className="daybook relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-1 flex-col" />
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

  function renderBody() {
    if (logger === "sleep") {
      return <SleepScreen onClose={() => setLogger(null)} />;
    }
    if (logger === "breast") {
      return <BreastScreen onClose={() => setLogger(null)} />;
    }
    if (logger === "medicine" || logger === "diaper" || logger === "health") {
      return <InstantScreen kind={logger} onClose={() => setLogger(null)} />;
    }
    if (tab === "home") {
      return (
        <HomeScreen
          onOpen={setLogger}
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
      className="daybook relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-1 flex-col"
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

      <div className="flex min-h-0 flex-1 flex-col">{renderBody()}</div>

      <nav className="flex shrink-0 border-t bg-background">
        <button
          type="button"
          className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${
            tab === "home" && !logger ? "text-foreground" : "text-muted-foreground"
          }`}
          onClick={() => setTab("home")}
        >
          {t(locale, "nav.home")}
        </button>
        <button
          type="button"
          className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] text-muted-foreground"
          data-inert="true"
        >
          {t(locale, "nav.statistics")}
        </button>
        <button
          type="button"
          className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${
            tab === "timeline" && !logger ? "text-foreground" : "text-muted-foreground"
          }`}
          onClick={() => setTab("timeline")}
        >
          {t(locale, "nav.timeline")}
        </button>
        <button
          type="button"
          className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] text-muted-foreground"
          data-inert="true"
        >
          {t(locale, "nav.development")}
        </button>
        <button
          type="button"
          className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${
            tab === "account" && !logger ? "text-foreground" : "text-muted-foreground"
          }`}
          onClick={() => setTab("account")}
        >
          {t(locale, "nav.account")}
        </button>
      </nav>

      <BabyDialog open={babyOpen} onClose={() => setBabyOpen(false)} />
    </main>
  );
}
