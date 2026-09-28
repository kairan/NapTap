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
  commitMemory,
  type DaybookMemory,
} from "./commit.ts";
import { loadDaybook, saveDaybook } from "./storage.ts";
import type { DaybookState } from "./types.ts";

export type { DaybookMemory };
export { SERVER_SNAPSHOT, commitMemory as commitTransition };

export type DaybookApi = {
  now: number;
  ready: boolean;
  recovered: boolean;
  saveError: boolean;
  store: DaybookState;
  commit(recipe: (state: DaybookState) => DaybookState): boolean;
};

let memory: DaybookMemory | null = null;
const listeners = new Set<() => void>();

function readMemory(): DaybookMemory {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  if (!memory) {
    const loaded = loadDaybook();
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
      store: snapshot.store,
      commit(recipe) {
        const current = readMemory();
        const { memory: next, ok } = commitMemory(current, recipe, saveDaybook);
        if (next.store !== current.store || next.saveError !== current.saveError) {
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
