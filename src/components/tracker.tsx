"use client";

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { entryConflict, newId } from "@/lib/entries";
import { emptyStore, loadStore, saveStore } from "@/lib/storage";
import type { AmountUnit, Baby, BreastSide, Entry, SleepKind, Store } from "@/lib/types";

type Snapshot = {
  ready: boolean;
  recovered: boolean;
  store: Store;
};

type Tracker = {
  ready: boolean;
  recovered: boolean;
  now: number;
  baby: Baby;
  entries: Entry[];
  updateBaby: (baby: Baby) => void;
  startSleep: (sleepKind: SleepKind, note: string) => void;
  endSleep: (id: string) => void;
  startBreast: (side: BreastSide, note: string) => void;
  endBreast: (id: string) => void;
  startBottle: (feedType: string, unit: AmountUnit, note: string) => void;
  endBottle: (id: string) => void;
  addEntry: (entry: Entry) => void;
  updateEntry: (entry: Entry) => void;
  deleteEntry: (id: string) => void;
};

const SERVER_SNAPSHOT: Snapshot = {
  ready: false,
  recovered: false,
  store: emptyStore(),
};

let memory: Snapshot | null = null;
const listeners = new Set<() => void>();

function readStore(): Snapshot {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  if (!memory) {
    const loaded = loadStore();
    if (loaded.recovered) saveStore(loaded.store);
    memory = { ready: true, recovered: loaded.recovered, store: loaded.store };
  }
  return memory;
}

function commit(recipe: (store: Store) => Store) {
  const current = readStore();
  const next = recipe(current.store);
  if (next === current.store) return;
  memory = { ready: true, recovered: current.recovered, store: next };
  saveStore(next);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const TrackerContext = createContext<Tracker | null>(null);

export function TrackerProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(subscribe, readStore, () => SERVER_SNAPSHOT);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const value = useMemo<Tracker>(
    () => ({
      ready: snapshot.ready,
      recovered: snapshot.recovered,
      now,
      baby: snapshot.store.baby,
      entries: snapshot.store.entries,
      updateBaby: (baby) => {
        commit((current) => ({
          ...current,
          baby: {
            name: baby.name.trim().slice(0, 40),
            birthDate: baby.birthDate,
          },
        }));
      },
      startSleep: (sleepKind, note) => {
        commit((current) => {
          if (current.entries.some((item) => item.kind === "sleep" && item.endedAt === null)) {
            return current;
          }
          const entry: Entry = {
            id: newId(),
            kind: "sleep",
            startedAt: new Date().toISOString(),
            endedAt: null,
            sleepKind,
            note: note.trim().slice(0, 500),
          };
          return { ...current, entries: [entry, ...current.entries] };
        });
      },
      endSleep: (id) => {
        const endedAt = new Date().toISOString();
        commit((current) => ({
          ...current,
          entries: current.entries.map((entry) =>
            entry.kind === "sleep" && entry.id === id && entry.endedAt === null
              ? { ...entry, endedAt }
              : entry,
          ),
        }));
      },
      startBreast: (side, note) => {
        commit((current) => {
          if (current.entries.some((item) => item.kind === "breast" && item.endedAt === null)) {
            return current;
          }
          const entry: Entry = {
            id: newId(),
            kind: "breast",
            side,
            startedAt: new Date().toISOString(),
            endedAt: null,
            note: note.trim().slice(0, 500),
          };
          return { ...current, entries: [entry, ...current.entries] };
        });
      },
      endBreast: (id) => {
        const endedAt = new Date().toISOString();
        commit((current) => ({
          ...current,
          entries: current.entries.map((entry) =>
            entry.kind === "breast" && entry.id === id && entry.endedAt === null
              ? { ...entry, endedAt }
              : entry,
          ),
        }));
      },
      startBottle: (feedType, unit, note) => {
        commit((current) => {
          if (current.entries.some((item) => item.kind === "bottle" && item.endedAt === null)) {
            return current;
          }
          const entry: Entry = {
            id: newId(),
            kind: "bottle",
            feedType: feedType.trim().slice(0, 80) || "Breast milk",
            amount: null,
            unit,
            startedAt: new Date().toISOString(),
            endedAt: null,
            note: note.trim().slice(0, 500),
          };
          return { ...current, entries: [entry, ...current.entries] };
        });
      },
      endBottle: (id) => {
        const endedAt = new Date().toISOString();
        commit((current) => ({
          ...current,
          entries: current.entries.map((entry) =>
            entry.kind === "bottle" && entry.id === id && entry.endedAt === null
              ? { ...entry, endedAt }
              : entry,
          ),
        }));
      },
      addEntry: (entry) => {
        commit((current) => {
          if (entryConflict(current.entries, entry)) return current;
          return { ...current, entries: [entry, ...current.entries] };
        });
      },
      updateEntry: (entry) => {
        commit((current) => {
          if (entryConflict(current.entries, entry)) return current;
          if (!current.entries.some((item) => item.id === entry.id)) return current;
          return {
            ...current,
            entries: current.entries.map((item) => (item.id === entry.id ? entry : item)),
          };
        });
      },
      deleteEntry: (id) => {
        commit((current) => ({
          ...current,
          entries: current.entries.filter((entry) => entry.id !== id),
        }));
      },
    }),
    [snapshot, now],
  );

  return <TrackerContext.Provider value={value}>{children}</TrackerContext.Provider>;
}

export function useTracker(): Tracker {
  const value = useContext(TrackerContext);
  if (!value) throw new Error("useTracker must be used within TrackerProvider");
  return value;
}
