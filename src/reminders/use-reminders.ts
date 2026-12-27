"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { upcomingNotifications } from "@/naptap/domain/reminders.ts";
import { failedWith, idle, loading, ok, type Remote } from "@/naptap/domain/remote.ts";
import { loadLog } from "@/naptap/storage/storage.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { withLock } from "../backup/lock.ts";
import { currentSubscription, permission, PushSilence, pushSupport, subscribe, unsubscribe } from "./browser.ts";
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
  /** The push service did not answer at start: they may be on or off. */
  | "unknown"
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

/** The status where the subscription does not matter; null where it decides. */
function statusWithoutPush(): ReminderStatus | null {
  const support = pushSupport();
  if (support !== "supported") return support;
  if (!publicKey()) return "unavailable";
  if (permission() === "denied") return "denied";
  if (permission() !== "granted" || !readDeviceSecret()) return "off";
  return null;
}

/** Reads the permission again: it can change while the push service takes its time. */
function statusWith(subscription: unknown): ReminderStatus {
  return statusWithoutPush() ?? (subscription ? "on" : "off");
}

/** Throws when the browser cannot say whether it holds a subscription. */
async function startingStatus(): Promise<ReminderStatus> {
  return statusWithoutPush() ?? statusWith(await currentSubscription(publicKey()!));
}

/** Whether a failed turn still says something true: what was asked can be asked again. */
function stillFailed(turn: "on" | "off", status: ReminderStatus): boolean {
  return turn === "off" ? status === "on" : status === "off" || status === "unknown";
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
  // `working` while one runs (also what stops a second tap), and `turns` counts them and the
  // checks, so a check that started before a turn or a newer check and ends after it is dropped.
  const working = useRef(false);
  const turns = useRef(0);
  const [failedTurn, setFailedTurn] = useState<"on" | "off" | null>(null);
  // Dropped for good, not hidden: it must not come back when the status changes again later.
  if (failedTurn !== null && !stillFailed(failedTurn, status)) setFailedTurn(null);
  // The same for the last upload: a notice from before reminders went off says nothing once they are on.
  if (status !== "on" && sync.kind !== "idle") setSync(idle);
  const [tick, setTick] = useState(0);
  // What the server last stored, so an unchanged list is not sent again.
  const sent = useRef<string | null>(null);
  // An upload waiting for the lock. One is enough: it reads the log when its turn comes, and each
  // can hold the lock for as long as the push service is given to answer.
  const queued = useRef(false);
  // An upload stood down for a turn on or off: the turn asks for it again when it ends.
  const stoodDown = useRef(false);
  const recheck = useRef(() => {});
  // This tab's own channel: a message sent through it reaches the other tabs and not this one.
  // Null where there is none: the other tabs read their status again when they are next shown.
  const channel = useRef<BroadcastChannel | null>(null);

  /** A turn that ran out of time can still happen: this tab and the others then read the status again. */
  const recheckWhenDone = useCallback((error: unknown) => {
    if (!(error instanceof PushSilence)) return;
    const done = () => {
      recheck.current();
      channel.current?.postMessage("changed");
    };
    error.late.then(done, done);
  }, []);

  // Reads the stored log under the lock, at send time: the log a moment ago may be stale.
  // Never subscribes: only turnOn does, so an upload that waited out a turnOff (in this tab or
  // another) finds no subscription and stands down instead of bringing it back.
  const upload = useCallback(async (): Promise<void> => {
    const send = async () => {
      queued.current = false;
      // A turn off is waiting for this lock: it goes first.
      if (working.current) {
        stoodDown.current = true;
        return;
      }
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
        // No answer is not "no subscription": reminders stay on, and the list can be sent again.
        setSync(failedWith("failed", retry));
        return;
      }
      if (!subscription) {
        setStatus(permission() === "denied" ? "denied" : "off");
        return;
      }
      const push = subscription.toJSON();
      const list = upcomingNotifications(loadLog().state, new Date());
      const signature = JSON.stringify([push.endpoint, list]);
      if (signature === sent.current) {
        // The server has it: a notice left by a push service that did not answer goes.
        setSync(ok(null));
        return;
      }
      setSync(loading);
      const answer = await putReminderList(secret, push, list);
      if (answer === "ok") {
        sent.current = signature;
        setSync(ok(null));
      } else {
        setSync(failedWith(answer, retry));
      }
    };
    // The notice goes at the tap: the answer can take a while.
    const retry = () => {
      setSync(loading);
      setTick((n) => n + 1);
    };
    if (queued.current) return;
    queued.current = true;
    try {
      await withLock(LOCK, send);
    } catch (error) {
      queued.current = false;
      throw error;
    }
  }, []);

  // Read at start, and again when another tab turns reminders on or off, or when this tab is shown
  // (a tab frozen in the background hears no message): a tab that still says "off" would not send
  // the list after the parent logs in it.
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const check = () => {
      if (working.current) return;
      turns.current += 1;
      const started = turns.current;
      const latest = () => live && !working.current && turns.current === started;
      startingStatus().then(
        (next) => {
          if (latest()) setStatus(next);
        },
        (error: unknown) => {
          // What this tab already knows stands.
          if (latest()) setStatus((current) => (current === "on" || current === "off" ? current : "unknown"));
          // The late answer is used as it is: asking again could run out of time again, for ever.
          if (error instanceof PushSilence) {
            error.late.then(
              (subscription) => {
                if (latest()) setStatus(statusWith(subscription));
              },
              () => {},
            );
          }
        },
      );
    };
    recheck.current = check;
    check();
    const shown = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", shown);
    try {
      channel.current = new BroadcastChannel(CHANNEL);
      channel.current.onmessage = check;
    } catch {
      channel.current = null;
    }
    return () => {
      live = false;
      recheck.current = () => {};
      document.removeEventListener("visibilitychange", shown);
      channel.current?.close();
      channel.current = null;
    };
  }, [enabled]);

  useEffect(() => {
    if (status !== "on") {
      sent.current = null;
      return;
    }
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

  const endTurn = useCallback(() => {
    working.current = false;
    if (stoodDown.current) setTick((n) => n + 1);
    stoodDown.current = false;
  }, []);

  const turnOn = useCallback(async () => {
    const key = publicKey();
    if (!key || working.current) return;
    setFailedTurn(null);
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
        setFailedTurn("on");
        return;
      }
      await subscribe(key);
      // "on" starts the upload, as it does for a phone that opens with reminders on.
      setStatus("on");
      channel.current?.postMessage("changed");
    } catch (error) {
      setFailedTurn("on");
      recheckWhenDone(error);
    } finally {
      endTurn();
      setBusy(false);
    }
  }, [endTurn, recheckWhenDone]);

  const turnOff = useCallback(async () => {
    if (working.current) return;
    setFailedTurn(null);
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
      setStatus("off");
      channel.current?.postMessage("changed");
    } catch (error) {
      setFailedTurn("off");
      recheckWhenDone(error);
    } finally {
      endTurn();
      setBusy(false);
    }
  }, [endTurn, recheckWhenDone]);

  return { status: enabled ? status : "unsupported", sync, busy, failed: failedTurn !== null, turnOn, turnOff };
}
