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
  confirmDevSampleOverwrite,
  daybookHasUserData,
  devSampleFromUrl,
  stripDevSampleParam,
} from "@/daybook/domain/dev-sample.ts";
import { DAYBOOK_KEY, loadDaybook, saveDaybook } from "./storage.ts";
import type { DaybookState } from "@/daybook/domain/types.ts";

export type { DaybookMemory };
export { SERVER_SNAPSHOT, commitMemory as commitTransition };

export type DaybookApi = {
  /** The clock as of the last one-second tick: what the screens show. */
  now: number;
  /**
   * The clock itself. A tap that starts or stops a timer is stamped with this, not with `now`,
   * which stands still for up to a second: two taps in one tick would otherwise store the same
   * instant, a start and a stop with no time between them. A provider without it has no tick.
   */
  readNow?: () => number;
  ready: boolean;
  recovered: boolean;
  saveError: boolean;
  store: DaybookState;
  commit(recipe: (state: DaybookState) => DaybookState, options?: CommitOptions): boolean;
};

let memory: DaybookMemory | null = null;
const listeners = new Set<() => void>();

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
        };
        return memory;
      }
    }
    if (loaded.recovered) {
      const saved = saveDaybook(loaded.state);
      memory = {
        ready: true,
        recovered: true,
        store: loaded.state,
        saveError: !saved,
      };
    } else {
      memory = {
        ready: true,
        recovered: false,
        store: loaded.state,
        saveError: false,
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

// The log as another tab of this phone last saved it, applied to the memory of this one. Events
// are not enough: a tab restored from the back-forward cache or frozen in the background misses
// the storage events, and its next save would overwrite what the other tab added. A missing or
// damaged save is not followed, so a log that is only in memory is never replaced by an empty one.
function memoryWithStoredLog(): DaybookMemory {
  const current = readMemory();
  try {
    if (window.localStorage.getItem(DAYBOOK_KEY) === null) return current;
  } catch {
    return current;
  }
  return adoptSavedState(current, loadDaybook()) ?? current;
}

function followStoredLog() {
  const next = memoryWithStoredLog();
  if (next !== readMemory()) publish(next);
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
      followStoredLog();
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) followStoredLog();
    }
    function onVisibility() {
      if (document.visibilityState === "visible") followStoredLog();
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const value = useMemo<DaybookApi>(
    () => ({
      now,
      readNow: () => Date.now(),
      ready: snapshot.ready,
      recovered: snapshot.recovered,
      saveError: snapshot.saveError,
      store: snapshot.store,
      commit(recipe, options) {
        // Start from what is saved now, not from this tab's copy, which may be stale.
        const current = memoryWithStoredLog();
        const { memory: next, ok } = commitMemory(current, recipe, saveDaybook, options);
        const shown = readMemory();
        if (next.store !== shown.store || next.saveError !== shown.saveError) {
          publish(next);
        }
        return ok;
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
