"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { withLock } from "@/backup/lock.ts";
import { BACKUP_LOCK_NAME } from "@/backup/record.ts";
import { INBOX_LOCK_NAME } from "@/inbox/record.ts";
import { RUNNING_VERSION, fetchLiveVersion, isOtherVersion } from "./version.ts";

/**
 * Loads the new version when the parent comes back to the app (ADR 0014). An installed app stays
 * in memory for days, and nothing else would ever load the page again. It reloads only while
 * `canReload` holds and before the first touch; otherwise the next return asks again. A version
 * that cannot be read says nothing: the app on screen works, and the parent asked for nothing.
 */
export function useNewVersion(canReload: boolean) {
  const canReloadNow = useRef(canReload);
  useLayoutEffect(() => {
    canReloadNow.current = canReload;
  });

  // Set to learn when everything asked of React before it is on screen: its effect runs then.
  const [drawn, setDrawn] = useState<{ done: () => void } | null>(null);
  useEffect(() => drawn?.done(), [drawn]);

  useEffect(() => {
    let visit = 0;
    let touched = false;
    let stopWaiting = () => {};

    async function onVisibility() {
      visit += 1;
      if (document.visibilityState !== "visible") return;
      touched = false;
      const thisVisit = visit;
      const undisturbed = () => visit === thisVisit && !touched && canReloadNow.current;

      const live = await fetchLiveVersion();
      if (!isOtherVersion(RUNNING_VERSION, live) || !undisturbed()) return;
      // Coming back also starts an upload and a pull. Wait for both, backup before inbox as a
      // restore does, so the reload does not cut them or the notice of what the pull added.
      await withLock(BACKUP_LOCK_NAME, () =>
        withLock(INBOX_LOCK_NAME, async () => {
          if (!undisturbed()) return;
          // The pull sets its notice just before it lets go of the lock, so `canReload` may still
          // be from before it.
          await new Promise<void>((done) => {
            stopWaiting = done;
            setDrawn({ done });
          });
          if (undisturbed()) window.location.reload();
        }),
      );
    }
    function onTouch() {
      touched = true;
    }

    const onVisible = () => void onVisibility();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pointerdown", onTouch, true);
    window.addEventListener("keydown", onTouch, true);
    return () => {
      visit += 1;
      // React drops a draw asked for by a screen that is gone, and the wait holds both locks.
      stopWaiting();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pointerdown", onTouch, true);
      window.removeEventListener("keydown", onTouch, true);
    };
  }, []);
}
