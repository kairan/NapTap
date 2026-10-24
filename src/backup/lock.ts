// One run at a time across the tabs of this phone. A tab that finds the lock busy waits for
// its turn instead of skipping: the run reads the saved log when it starts, so the newest
// change is never left behind because the other tab closed first. Where Web Locks do not
// exist, runs of one name still queue in this tab.
const queues = new Map<string, Promise<unknown>>();

export async function withLock(name: string, run: () => Promise<void>): Promise<void> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (locks) {
    await locks.request(name, run);
    return;
  }
  const turn = (queues.get(name) ?? Promise.resolve()).then(run);
  queues.set(name, turn.catch(() => undefined));
  await turn;
}
