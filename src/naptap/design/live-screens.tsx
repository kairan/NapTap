"use client";

import { useState } from "react";
import { DayScreen } from "@/naptap/day/day-screen.tsx";
import { DayViewSwitch } from "@/naptap/day/view-switch";
import type { DaySimulation } from "@/naptap/domain/day-plan.ts";
import { EditEntryScreen } from "@/naptap/logger/edit-entry-screen.tsx";
import { newOrEdit, type LoggerRoute } from "@/naptap/logger/logger-route.ts";
import { NewEntryScreen } from "@/naptap/logger/new-entry-screen.tsx";
import { AppShell } from "@/naptap/shell";
import { startOfDay } from "@/naptap/domain/time.ts";
import { parseDayKey } from "@/naptap/domain/view.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { TodayScreen } from "@/naptap/today/today-screen.tsx";
import { Phone } from "./board-parts.tsx";
import { DesignLog, runQuickLog } from "./design-log.tsx";
import { DESIGN_NOW, type DesignScenario } from "./fixtures.ts";
import { TabBar } from "./navigation.tsx";

const noop = () => {};

/**
 * Hoje as the app draws it, against the board's log in memory: circles log, panels open, rows
 * open their logger, and the tab bar sits over it. Nothing reaches the parent's own log.
 */
function TodayInMemory({ withNav }: { withNav: boolean }) {
  const { commit } = useLog();
  const [logger, setLogger] = useState<LoggerRoute | null>(null);
  const [simulation, setSimulation] = useState<DaySimulation | null>(null);
  const close = () => setLogger(null);
  if (logger?.mode === "edit") return <EditEntryScreen entryId={logger.entryId} onClose={close} />;
  if (logger?.mode === "new") return <NewEntryScreen target={logger.what} onClose={close} />;
  return (
    <>
      <TodayScreen
        onSeeDay={noop}
        onOpenLogger={setLogger}
        onQuickLog={(action) => {
          const opens = runQuickLog(commit, action);
          if (opens) setLogger(newOrEdit({ kind: opens }));
        }}
        onEdit={(entryId) => setLogger({ mode: "edit", entryId })}
        onAvatar={noop}
        simulation={simulation}
        onSimulate={setSimulation}
      />
      {withNav ? <TabBar current="today" /> : null}
    </>
  );
}

export function LiveToday({ scenario = "idle", withNav = true }: { scenario?: DesignScenario; withNav?: boolean }) {
  return (
    <Phone>
      <DesignLog scenario={scenario}>
        <TodayInMemory withNav={withNav} />
      </DesignLog>
    </Phone>
  );
}

function DayInMemory({ withNav }: { withNav: boolean }) {
  const { commit, store } = useLog();
  const [day, setDay] = useState<string | null>(null);
  return (
    <>
      <DayScreen
        day={day ? parseDayKey(day) : startOfDay(DESIGN_NOW)}
        onEdit={noop}
        onOpenLogger={noop}
        onAvatar={noop}
        onSelectDay={setDay}
        onQuickLog={(action) => void runQuickLog(commit, action)}
        viewSwitch={<DayViewSwitch locale={store.locale} view="day" onView={noop} />}
      />
      {withNav ? <TabBar current="day" /> : null}
    </>
  );
}

export function LiveDay({ scenario = "idle", withNav = true }: { scenario?: DesignScenario; withNav?: boolean }) {
  return (
    <Phone>
      <DesignLog scenario={scenario}>
        <DayInMemory withNav={withNav} />
      </DesignLog>
    </Phone>
  );
}

/**
 * The whole app shell, tabs and loggers and sheets, over the board's log in memory. Its tab
 * bar is the real one. Opening a modal sheet in it (the + of Hoje or Dia) makes the rest of this page inert
 * and hides every tab bar on the board, as `.sky:has(.is-open-sheet)` matches the board's root
 * too: close the sheet to go on.
 */
export function LiveShell() {
  return (
    <Phone>
      <DesignLog>
        <AppShell />
      </DesignLog>
    </Phone>
  );
}
