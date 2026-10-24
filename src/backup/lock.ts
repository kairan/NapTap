// One run at a time across the tabs of this phone. A tab that finds the lock busy waits for
// its turn instead of skipping: the run reads the saved log when it starts, so the newest
// change is never left behind because the other tab closed first.
export async function withLock(name: string, run: () => Promise<void>): Promise<void> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return run();
  await locks.request(name, run);
}
