"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { upcomingNotifications } from "@/naptap/domain/reminders.ts";
import { failedWith, idle, loading, ok, type Remote } from "@/naptap/domain/remote.ts";
import { loadLog } from "@/naptap/storage/storage.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { withLock } from "../backup/lock.ts";
import { currentSubscription, permission, pushSupport, subscribe, unsubscribe } from "./browser.ts";
import { deleteReminderDevice, putReminderList } from "./client.ts";
import { ensureDeviceSecret, readDeviceSecret } from "./device.ts";
import { remindersEnabled } from "./flag.ts";

export type ReminderStatus =
  /** Reading the permission and the subscription. */
  | "checking"
  | "unsupported"
  /** An iPhone with NapTap in a Safari tab: Web Push needs it on the home screen. */
  | "needs-install"
  /** This build has no VAPID key: the server could not send anyway. */
  | "unavailable"
  /** The parent blocked notifications for NapTap in the browser or the system. */
  | "denied"
  | "off"
  | "on";

export type SyncProblem = "unavailable" | "full" | "busy" | "failed";

export type Reminders = {
  status: ReminderStatus;
  /** The last time the list was sent to the server. */
  sync: Remote<null, SyncProblem>;
  busy: boolean;
  /** Turning on or off failed in the browser (not the server, which `sync` says). */
  failed: boolean;
  turnOn(): Promise<void>;
  turnOff(): Promise<void>;
};

const LOCK = "naptap.reminders";
/** Where a tab says it turned reminders on or off, so the others read their status again. */
const CHANNEL = "naptap.reminders";
/** Commits come in bursts (a stop, then a save): one upload after the burst. */
const SETTLE_MS = 800;
/** While the app stays open, the list's window moves with the clock. */
const REFRESH_MS = 60 * 60_000;

function publicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null;
}

async function startingStatus(): Promise<ReminderStatus> {
  const support = pushSupport();
  if (support !== "supported") return support;
  const key = publicKey();
  if (!key) return "unavailable";
  if (permission() === "denied") return "denied";
  if (permission() !== "granted" || !readDeviceSecret()) return "off";
  try {
    return (await currentSubscription(key)) ? "on" : "off";
  } catch {
    return "off";
  }
}

function tellOtherTabs(): void {
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage("changed");
    channel.close();
  } catch {
    // No channel: the other tabs read their status again when they are next shown.
  }
}

/**
 * Reminders for the whole app (ADR 0012): whether they are on, and while they are, the server's
 * list follows the log wherever the parent is. Inside LogProvider, once.
 */
export function useReminders(): Reminders {
  const { store } = useLog();
  const enabled = remindersEnabled();
  const [status, setStatus] = useState<ReminderStatus>("checking");
  const [sync, setSync] = useState<Remote<null, SyncProblem>>(idle);
  const [busy, setBusy] = useState(false);
  // For the status check, which must not overwrite what a turn on or off in this tab is setting:
  // `working` while one runs, and `turns` counts them, so a check that started before one and
  // ends after it is dropped.
  const working = useRef(false);
  const turns = useRef(0);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  // What the server last stored, so an unchanged list is not sent again.
  const sent = useRef<string | null>(null);

  // Reads the stored log under the lock, at send time: the log a moment ago may be stale.
  // Never subscribes: only turnOn does, so an upload that waited out a turnOff (in this tab or
  // another) finds no subscription and stands down instead of bringing it back.
  const upload = useCallback(async (): Promise<void> => {
    await withLock(LOCK, async () => {
      const secret = readDeviceSecret();
      const key = publicKey();
      if (!secret || !key) {
        setStatus((current) => (current === "on" ? "off" : current));
        return;
      }
      let subscription: PushSubscription | null;
      try {
        subscription = await currentSubscription(key);
      } catch {
        subscription = null;
      }
      if (!subscription) {
        setStatus(permission() === "denied" ? "denied" : "off");
        return;
      }
      const push = subscription.toJSON();
      const list = upcomingNotifications(loadLog().state, new Date());
      const signature = JSON.stringify([push.endpoint, list]);
      if (signature === sent.current) return;
      setSync(loading);
      const answer = await putReminderList(secret, push, list);
      if (answer === "ok") {
        sent.current = signature;
        setSync(ok(null));
      } else {
        setSync(failedWith(answer, () => setTick((n) => n + 1)));
      }
    });
  }, []);

  // Read at start, and again when another tab turns reminders on or off, or when this tab is shown
  // (a tab frozen in the background hears no message): a tab that still says "off" would not send
  // the list after the parent logs in it.
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const check = () => {
      if (working.current) return;
      const started = turns.current;
      void startingStatus().then((next) => {
        if (live && !working.current && turns.current === started) setStatus(next);
      });
    };
    check();
    const shown = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", shown);
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(CHANNEL);
      channel.onmessage = check;
    } catch {
      channel = null;
    }
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", shown);
      channel?.close();
    };
  }, [enabled]);

  useEffect(() => {
    if (status !== "on") return;
    const timer = window.setTimeout(() => void upload(), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [status, store, tick, upload]);

  useEffect(() => {
    if (status !== "on") return;
    const again = () => {
      if (document.visibilityState === "visible") setTick((n) => n + 1);
    };
    // Back online, a list that failed is sent again: what comes due before it arrives is not sent.
    const online = () => setTick((n) => n + 1);
    const interval = window.setInterval(again, REFRESH_MS);
    document.addEventListener("visibilitychange", again);
    window.addEventListener("online", online);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("online", online);
    };
  }, [status]);

  const turnOn = useCallback(async () => {
    const key = publicKey();
    if (!key || busy) return;
    setFailed(false);
    setBusy(true);
    working.current = true;
    turns.current += 1;
    try {
      const answer = await Notification.requestPermission();
      if (answer !== "granted") {
        setStatus(answer === "denied" ? "denied" : "off");
        return;
      }
      if (!ensureDeviceSecret()) {
        setFailed(true);
        return;
      }
      await subscribe(key);
      sent.current = null;
      // "on" starts the upload, as it does for a phone that opens with reminders on.
      setStatus("on");
      tellOtherTabs();
    } catch {
      setFailed(true);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }, [busy]);

  const turnOff = useCallback(async () => {
    if (busy) return;
    setFailed(false);
    setBusy(true);
    working.current = true;
    turns.current += 1;
    try {
      await withLock(LOCK, async () => {
        await unsubscribe();
        // A device the server could not forget now goes at its next push, which the push
        // service answers "gone" for an ended subscription, or after 30 quiet days. The secret
        // stays: turning on again is the same device, not one more against the network's limit.
        const secret = readDeviceSecret();
        if (secret) await deleteReminderDevice(secret);
      });
      sent.current = null;
      setSync(idle);
      setStatus("off");
      tellOtherTabs();
    } catch {
      setFailed(true);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }, [busy]);

  return { status: enabled ? status : "unsupported", sync, busy, failed, turnOn, turnOff };
}
