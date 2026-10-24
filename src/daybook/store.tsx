"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  SERVER_SNAPSHOT,
  adoptSavedState,
  commitMemory,
  type CommitOptions,
  type DaybookMemory,
} from "./commit.ts";
import {
  dismissLegacyHint as persistLegacyHintDismissed,
  shouldShowLegacyHint,
} from "./legacy-hint.ts";
import {
  confirmDevSampleOverwrite,
  daybookHasUserData,
  devSampleFromUrl,
  stripDevSampleParam,
} from "./dev-sample.ts";
import { DAYBOOK_KEY, loadDaybook, saveDaybook } from "./storage.ts";
import type { DaybookState } from "./types.ts";

export type { DaybookMemory };
export { SERVER_SNAPSHOT, commitMemory as commitTransition };

export type DaybookApi = {
  now: number;
  ready: boolean;
  recovered: boolean;
  saveError: boolean;
  showLegacyHint: boolean;
  store: DaybookState;
  commit(recipe: (state: DaybookState) => DaybookState, options?: CommitOptions): boolean;
  dismissLegacyHint(): void;
};

let memory: DaybookMemory | null = null;
const listeners = new Set<() => void>();

function legacyHintVisible(): boolean {
  return shouldShowLegacyHint(window.localStorage);
}

function readMemory(): DaybookMemory {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  if (!memory) {
    const loaded = loadDaybook();
    const devSample = devSampleFromUrl();
    if (devSample) {
      stripDevSampleParam();
      const useSample =
        !daybookHasUserData(loaded.state) ||
        confirmDevSampleOverwrite(loaded.state.locale);
      if (useSample) {
        const saved = saveDaybook(devSample);
        memory = {
          ready: true,
          recovered: false,
          store: devSample,
          saveError: !saved,
          showLegacyHint: legacyHintVisible(),
        };
        return memory;
      }
    }
    const showLegacyHint = legacyHintVisible();
    if (loaded.recovered) {
      const saved = saveDaybook(loaded.state);
      memory = {
        ready: true,
        recovered: true,
        store: loaded.state,
        saveError: !saved,
        showLegacyHint,
      };
    } else {
      memory = {
        ready: true,
        recovered: false,
        store: loaded.state,
        saveError: false,
        showLegacyHint,
      };
    }
  }
  return memory;
}

// For tests that mount DaybookProvider more than once in one module: the log in memory is a
// module singleton, so each test starts from what is saved instead of the last test's log.
export function resetDaybookMemoryForTests() {
  memory = null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(next: DaybookMemory) {
  memory = next;
  for (const listener of listeners) listener();
}

export const DaybookContext = createContext<DaybookApi | null>(null);

export function DaybookTestProvider({
  value,
  children,
}: {
  value: DaybookApi;
  children: ReactNode;
}) {
  return (
    <DaybookContext.Provider value={value}>{children}</DaybookContext.Provider>
  );
}

export function DaybookProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribe,
    readMemory,
    () => SERVER_SNAPSHOT,
  );
  const [now, setNow] = useState(() => Date.now());

  // A commit in another tab of this phone: follow it, so ours does not overwrite it.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== DAYBOOK_KEY || event.newValue === null) return;
      const next = adoptSavedState(readMemory(), loadDaybook());
      if (next) publish(next);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const value = useMemo<DaybookApi>(
    () => ({
      now,
      ready: snapshot.ready,
      recovered: snapshot.recovered,
      saveError: snapshot.saveError,
      showLegacyHint: snapshot.showLegacyHint,
      store: snapshot.store,
      commit(recipe, options) {
        const current = readMemory();
        const { memory: next, ok } = commitMemory(current, recipe, saveDaybook, options);
        if (next.store !== current.store || next.saveError !== current.saveError) {
          publish(next);
        }
        return ok;
      },
      dismissLegacyHint() {
        const current = readMemory();
        if (!current.showLegacyHint) return;
        persistLegacyHintDismissed();
        publish({ ...current, showLegacyHint: false });
      },
    }),
    [snapshot, now],
  );

  return (
    <DaybookContext.Provider value={value}>{children}</DaybookContext.Provider>
  );
}

export function useDaybook(): DaybookApi {
  const value = useContext(DaybookContext);
  if (!value) throw new Error("useDaybook must be used within DaybookProvider");
  return value;
}
