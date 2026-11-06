// Keys this app wrote under its earlier name. A phone that saved a log before the rename still
// holds them, and renaming a key without moving its value would start that phone from an empty
// log. This is the only file that spells the old names; src/guards/shape.test.ts refuses them
// anywhere else.
const MOVED: ReadonlyArray<readonly [from: string, to: string]> = [
  ["naptap.daybook.v1", "naptap.log.v1"],
  ["naptap.daybook.backup.v1", "naptap.backup.v1"],
  ["naptap.daybook.inbox.v1", "naptap.inbox.v1"],
];

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

/** The pairs, for the test that pins them to the live constants. */
export const MOVED_KEYS = MOVED;

/**
 * Moves each old key's value to its new key, then removes the old one. A new key that is already
 * there wins and the old one is dropped, so a phone that has run this once is never overwritten by
 * a tab that was open before the update and wrote to the old name. The old key goes only once the
 * new one holds the same text or text that parses, so a full or failing storage leaves the log
 * where it was, and a damaged new key does not cost the last intact copy.
 */
export function moveLegacyKeys(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  for (const [from, to] of MOVED) {
    try {
      const old = storage.getItem(from);
      if (old === null) continue;
      if (storage.getItem(to) === null) storage.setItem(to, old);
      const now = storage.getItem(to);
      if (now !== null && (now === old || parses(now))) storage.removeItem(from);
    } catch {
      // Storage refused: the old value stays, and the next load tries again.
    }
  }
}

function parses(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
