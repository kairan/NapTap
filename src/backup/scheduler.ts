export const UPLOAD_DELAY_MS = 10_000;
export const UPLOAD_MIN_GAP_MS = 60_000;

type Timers = {
  now(): number;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

const realTimers: Timers = {
  now: () => Date.now(),
  setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as number),
};

/**
 * When uploads run: about 10 seconds after the last change, at most once a minute,
 * and right away when the app comes back to the foreground (ADR 0001, section 5).
 * Runs never overlap in one tab.
 */
export function createUploadScheduler(run: () => Promise<void>, timers: Timers = realTimers) {
  let handle: unknown = null;
  let lastStart = Number.NEGATIVE_INFINITY;
  let running = false;
  let again = false;

  async function start() {
    handle = null;
    if (running) {
      again = true;
      return;
    }
    running = true;
    lastStart = timers.now();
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

  function schedule() {
    if (handle !== null) timers.clearTimeout(handle);
    const wait = Math.max(UPLOAD_DELAY_MS, lastStart + UPLOAD_MIN_GAP_MS - timers.now());
    handle = timers.setTimeout(() => void start(), wait);
  }

  return {
    /** The log changed. */
    changed: schedule,
    /** The app came back to the foreground, or the phone came back online. */
    foreground() {
      if (handle !== null) timers.clearTimeout(handle);
      void start();
    },
    stop() {
      if (handle !== null) timers.clearTimeout(handle);
      handle = null;
      again = false;
    },
  };
}
