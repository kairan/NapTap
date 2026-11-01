type Timers = {
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

const realTimers: Timers = {
  setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as number),
};

/**
 * When uploads run: as soon as the log changes, and when the app comes back to the
 * foreground (ADR 0001, section 5). Changes made in one tick go in one upload. Runs never
 * overlap in one tab: a change while one is out sends one more when it ends, so a burst of
 * taps is at most two uploads in a row.
 */
export function createUploadScheduler(run: () => Promise<void>, timers: Timers = realTimers) {
  let handle: unknown = null;
  let running = false;
  let again = false;

  async function start() {
    handle = null;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      await run();
    } finally {
      running = false;
      if (again) {
        again = false;
        schedule();
      }
    }
  }

  // The next turn of the event loop, not this one: a start and a stop committed in one
  // handler are one upload.
  function schedule() {
    if (handle !== null) return;
    handle = timers.setTimeout(() => void start(), 0);
  }

  return {
    /** The log changed. */
    changed: schedule,
    /** The app came back to the foreground, or the phone came back online. */
    foreground() {
      if (handle !== null) timers.clearTimeout(handle);
      handle = null;
      void start();
    },
    stop() {
      if (handle !== null) timers.clearTimeout(handle);
      handle = null;
      again = false;
    },
  };
}
