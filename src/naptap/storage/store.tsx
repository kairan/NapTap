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
  type CommitOutcome,
  type LogMemory,
  type LogRecipe,
} from "./commit.ts";
import {
  confirmDevSampleOverwrite,
  logHasUserData,
  devSampleFromUrl,
  stripDevSampleParam,
} from "@/naptap/domain/dev-sample.ts";
import { moveLegacyKeys } from "./legacy-keys.ts";
import { LOG_KEY, loadLog, saveLog } from "./storage.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import type { MessageKey } from "@/naptap/i18n.ts";

export type { CommitOutcome, LogMemory, LogRecipe };
export { SERVER_SNAPSHOT, commitMemory as commitTransition };

export type LogApi = {
  /** The clock as of the last one-second tick: what the screens show, never what they store. */
  now: number;
  /**
   * The clock itself, for a check a form makes before it commits. `now` stands still for up to a
   * second, so a time typed a moment ago can read as ahead of it. What a commit writes is stamped
   * with the recipe's `at` instead.
   */
  readNow: () => number;
  ready: boolean;
  recovered: boolean;
  saveError: boolean;
  store: LogState;
  /**
   * Builds the next log from the stored one and saves it. `at` is `readNow()` as the commit runs:
   * two taps in one tick would otherwise store the same instant, a start and a stop with no time
   * between them.
   */
  commit<P extends string = MessageKey>(recipe: LogRecipe<P>, options?: CommitOptions): CommitOutcome<P>;
};

let memory: LogMemory | null = null;
const listeners = new Set<() => void>();

function readMemory(): LogMemory {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  if (!memory) {
    // First read on this page, before the cloud copy and the inbox read their own keys below it.
    moveLegacyKeys();
    const loaded = loadLog();
    const devSample = devSampleFromUrl(new Date());
    if (devSample) {
      stripDevSampleParam();
      const useSample =
        !logHasUserData(loaded.state) ||
        confirmDevSampleOverwrite(loaded.state.locale);
      if (useSample) {
        const saved = saveLog(devSample);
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
      const saved = saveLog(loaded.state);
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

// For tests that mount LogProvider more than once in one module: the log in memory is a
// module singleton, so each test starts from what is saved instead of the last test's log.
export function resetLogMemoryForTests() {
  memory = null;
}

// The log as another tab of this phone last saved it, applied to the memory of this one. Events
// are not enough: a tab restored from the back-forward cache or frozen in the background misses
// the storage events, and its next save would overwrite what the other tab added. A missing or
// damaged save is not followed, so a log that is only in memory is never replaced by an empty one.
function memoryWithStoredLog(): LogMemory {
  const current = readMemory();
  try {
    if (window.localStorage.getItem(LOG_KEY) === null) return current;
  } catch {
    return current;
  }
  return adoptSavedState(current, loadLog()) ?? current;
}

function followStoredLog() {
  const next = memoryWithStoredLog();
  if (next !== readMemory()) publish(next);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(next: LogMemory) {
  memory = next;
  for (const listener of listeners) listener();
}

export const LogContext = createContext<LogApi | null>(null);

export function LogTestProvider({
  value,
  children,
}: {
  value: LogApi;
  children: ReactNode;
}) {
  return (
    <LogContext.Provider value={value}>{children}</LogContext.Provider>
  );
}

export function LogProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribe,
    readMemory,
    () => SERVER_SNAPSHOT,
  );
  const [now, setNow] = useState(() => Date.now());

  // A commit in another tab of this phone: follow it, so ours does not overwrite it.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== LOG_KEY || event.newValue === null) return;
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

  const value = useMemo<LogApi>(
    () => ({
      now,
      readNow: () => Date.now(),
      ready: snapshot.ready,
      recovered: snapshot.recovered,
      saveError: snapshot.saveError,
      store: snapshot.store,
      commit<P extends string>(recipe: LogRecipe<P>, options?: CommitOptions) {
        // Start from what is saved now, not from this tab's copy, which may be stale.
        const current = memoryWithStoredLog();
        const { memory: next, outcome } = commitMemory(current, recipe, saveLog, new Date(Date.now()), options);
        const shown = readMemory();
        if (next.store !== shown.store || next.saveError !== shown.saveError) {
          publish(next);
        }
        return outcome;
      },
    }),
    [snapshot, now],
  );

  return (
    <LogContext.Provider value={value}>{children}</LogContext.Provider>
  );
}

export function useLog(): LogApi {
  const value = useContext(LogContext);
  if (!value) throw new Error("useLog must be used within LogProvider");
  return value;
}
