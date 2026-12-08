"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { quickLog, type QuickAction } from "@/naptap/domain/quick-log.ts";
import type { Locale, LogState } from "@/naptap/domain/types.ts";
import type { SkyAppearance } from "@/naptap/domain/appearance.ts";
import { commitState } from "@/naptap/storage/commit.ts";
import { LogTestProvider, type LogApi } from "@/naptap/storage/store.tsx";
import type { Reminder } from "@/naptap/domain/reminders.ts";
import { DESIGN_NOW_MS, designState, type DesignScenario } from "./fixtures.ts";

/** What the board's top bar chose: the sky every card is drawn in, and the language. */
export const DesignContext = createContext<{ locale: Locale; sky: SkyAppearance }>({ locale: "pt", sky: "day" });

export function useDesign() {
  return useContext(DesignContext);
}

/**
 * A log in memory for the components a card renders. It goes through the app's own
 * LogTestProvider, so useLog() works, and it never reads or writes localStorage: the parent's
 * log at naptap.log.v1 is not touched by anything on this page. The clock stands still at
 * DESIGN_NOW, readNow and commits included, so every card shows the same minute.
 */
export function DesignLog({
  scenario = "idle",
  failSaves = false,
  reminders,
  children,
}: {
  scenario?: DesignScenario;
  /** Every commit answers false, as a full phone would: the form shows its own failure. */
  failSaves?: boolean;
  /** Optional reminder rules overlaid onto the fixture log for reminder previews. */
  reminders?: Reminder[];
  children: ReactNode;
}) {
  const { locale, sky } = useDesign();
  const base = designState(scenario, locale, sky);
  const initial = reminders ? { ...base, reminders } : base;
  // The sky is pinned in the log too, so a whole shell drawn from it (AppShell) shows the
  // board's sky instead of the one for 18:04.
  return (
    <MemoryLog key={`${scenario}-${locale}-${sky}-${reminders?.length ?? 0}`} initial={initial} failSaves={failSaves}>
      {children}
    </MemoryLog>
  );
}

function MemoryLog({ initial, failSaves, children }: { initial: LogState; failSaves: boolean; children: ReactNode }) {
  const current = useRef(initial);
  const [store, setStore] = useState(initial);
  const api: LogApi = {
    now: DESIGN_NOW_MS,
    readNow: () => DESIGN_NOW_MS,
    ready: true,
    recovered: false,
    saveError: false,
    store,
    commit(recipe) {
      const save = (next: LogState) => {
        if (failSaves) return false;
        current.current = next;
        setStore(next);
        return true;
      };
      return commitState(current.current, recipe, save, new Date(DESIGN_NOW_MS)).outcome;
    },
  };
  return <LogTestProvider value={api}>{children}</LogTestProvider>;
}

/** What the shell does with a circle's tap (shell.tsx, runQuickLog), against the board's clock. */
export function runQuickLog(commit: LogApi["commit"], action: QuickAction): "medicine" | "health" | null {
  const opened: { kind: "medicine" | "health" | null } = { kind: null };
  commit((state, at) => {
    const result = quickLog(state, action, at);
    opened.kind = result.openLogger;
    return result.change;
  });
  return opened.kind;
}
