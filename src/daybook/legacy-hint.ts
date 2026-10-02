import { parseStore, STORAGE_KEY } from "@/lib/storage";
import { loadDaybook } from "./storage.ts";
import type { DaybookState } from "./types.ts";

export const LEGACY_HINT_DISMISSED_KEY = "naptap.daybook.legacy-hint-dismissed.v1";

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function daybookLooksUnused(state: DaybookState): boolean {
  return (
    state.entries.length === 0 &&
    state.baby.name.trim() === "" &&
    state.baby.birthDate === null
  );
}

export function legacyLogHasData(storage: StorageLike): boolean {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return false;
    const store = parseStore(JSON.parse(raw) as unknown);
    if (!store) return false;
    return (
      store.entries.length > 0 ||
      store.baby.name.trim() !== "" ||
      store.baby.birthDate !== null
    );
  } catch {
    return false;
  }
}

export function shouldShowLegacyHint(storage: StorageLike): boolean {
  if (storage.getItem(LEGACY_HINT_DISMISSED_KEY) !== null) return false;
  if (!legacyLogHasData(storage)) return false;
  const { state } = loadDaybook(storage);
  return daybookLooksUnused(state);
}

export function dismissLegacyHint(storage: StorageLike = defaultStorage()): void {
  storage.setItem(LEGACY_HINT_DISMISSED_KEY, "1");
}

function defaultStorage(): StorageLike {
  if (typeof localStorage === "undefined") {
    return {
      getItem: () => null,
      setItem: () => undefined,
    };
  }
  return localStorage;
}
