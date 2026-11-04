"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { onAccountEnded, onCopySynced } from "../backup/copy-events.ts";
import { withLock } from "../backup/lock.ts";
import { loadBackupRecord } from "../backup/record.ts";
import type { CloudCopy } from "../backup/use-cloud-copy.ts";
import { loadDaybook } from "@/daybook/storage/storage.ts";
import { createAssistantKeyAction, revokeAssistantKeyAction } from "./actions.ts";
import { useDaybook } from "@/daybook/storage/store.tsx";
import { assistantInboxEnabled } from "./flag.ts";
import { inboxApi } from "./client.ts";
import {
  ackSynced,
  confirmBatch,
  discardBatch,
  runPull,
  undoApplied,
  type Landed,
  type Passed,
  type PullDeps,
} from "./pull.ts";
import {
  INBOX_LOCK_NAME,
  inboxRecordFromSnapshot,
  inboxRecordSnapshot,
  loadInboxRecord,
  saveInboxRecord,
  subscribeInboxRecord,
  type InboxRecord,
} from "./record.ts";

const LOCK_NAME = INBOX_LOCK_NAME;
// The quiet timer: while the app is open and visible, look again this often.
export const PULL_EVERY_MS = 60_000;
// How long the toast, and its Desfazer, stay (ADR 0002, section 4).
export const TOAST_MS = 8000;

/** What the last pull did to the log, for the toast. */
export type Landing = { id: number; applied: Landed[]; skipped: Passed[] };

export type AssistantInbox = {
  /** What this phone remembers about the inbox, for the signed-in account; null if nothing. */
  record: InboxRecord | null;
  /** "apply" on a linked phone, "peek" when signed in but not linked, "off" otherwise. */
  mode: "off" | "peek" | "apply";
  landing: Landing | null;
  dismissLanding(): void;
  /** Desfazer: remove what the toast named and tell the server it was discarded. */
  undo(): Promise<void>;
  /**
   * The assistant key just made, kept here (not in the Conta screen) so leaving Conta before
   * "Já guardei a chave" does not lose the only copy. Memory only: it is never saved, and it is
   * dropped when it is hidden or the account changes.
   */
  revealedKey: string | null;
  hideKey(): void;
  /**
   * Makes a new key (revoking the old one) and keeps it for the Conta screen to show. The call
   * lives here, not in the screen, so leaving Conta while it is out cannot start a second one.
   * False when it failed.
   */
  makeKey(): Promise<boolean>;
  /** Revokes the key. False when it failed. */
  dropKey(): Promise<boolean>;
  /** A key call is in flight. */
  keyBusy: boolean;
  /**
   * A key was made in this session and the session has not said so yet, so it counts as a key:
   * making another asks first. Held here, not in the Conta screen, so leaving Conta keeps it.
   */
  keyMade: boolean;
  /** The parent said yes to a held batch. */
  addBatch(batchId: string): Promise<void>;
  /** The parent said no to a held batch. */
  discardHeld(batchId: string): Promise<void>;
};

/**
 * Runs the pull for the whole app (ADR 0002, section 4): on open, when the app comes back to
 * the foreground or online, and on a quiet timer, never inside a tap. Only a linked phone
 * applies; a signed-in phone that is not linked only looks, so Conta can say items are
 * waiting. Two tabs share a Web Lock so they do not apply the same item twice.
 */
export function useAssistantInbox(cloud: CloudCopy): AssistantInbox {
  const { commit, recovered } = useDaybook();
  const commitRef = useRef(commit);
  // When the saved log could not be read, the provider replaced it with an empty one before any
  // effect ran. That empty log is not the parent deleting rows, so nothing is judged by it.
  const recoveredRef = useRef(recovered);
  useEffect(() => {
    commitRef.current = commit;
    recoveredRef.current = recovered;
  }, [commit, recovered]);

  const text = useSyncExternalStore(subscribeInboxRecord, inboxRecordSnapshot, () => null);
  const parsed = useMemo(() => inboxRecordFromSnapshot(text), [text]);
  const record = parsed && parsed.accountId === cloud.accountId ? parsed : null;
  const [landing, setLanding] = useState<Landing | null>(null);
  const [revealed, setRevealed] = useState<{ accountId: string; key: string } | null>(null);
  const [madeFor, setMadeFor] = useState<string | null>(null);
  // The session now says there is a key: it is the source again.
  if (madeFor !== null && cloud.assistantKey) setMadeFor(null);
  const landingCount = useRef(0);
  const pullNowRef = useRef<(() => Promise<void>) | null>(null);

  const { accountId, phase, refresh } = cloud;
  const mode =
    !assistantInboxEnabled() || !accountId
      ? "off"
      : phase === "linked"
        ? "apply"
        : phase === "ask-copy" || phase === "offer-restore" || phase === "choose"
          ? "peek"
          : "off";

  const makeDeps = useCallback(
    (): PullDeps | null =>
      mode === "off" || !accountId
        ? null
        : {
            api: inboxApi,
            loadState() {
              const saved = loadDaybook();
              return saved.recovered || recoveredRef.current ? null : saved.state;
            },
            commit: (recipe, options) => commitRef.current(recipe, options),
            loadRecord: () => loadInboxRecord(),
            saveRecord: (next) => void saveInboxRecord(next),
            // A pull that outlives the link (sign-out elsewhere, a deleted account) writes nothing.
            active: () => mode === "peek" || loadBackupRecord()?.accountId === accountId,
            now: () => new Date(),
          },
    [mode, accountId],
  );

  useEffect(() => {
    const base = makeDeps();
    if (!base || !accountId || mode === "off") return;
    let stopped = false;
    // Once this effect is torn down (the account changed or went away) the pull is over,
    // whichever mode it ran in: it writes nothing to the record and adds no row to the log.
    const deps: PullDeps = { ...base, active: () => !stopped && base.active() };
    const pull = () =>
      withLock(LOCK_NAME, async () => {
        if (stopped) return;
        const outcome = await runPull(deps, accountId, mode);
        if (stopped) return;
        if (outcome.kind === "signed-out") refresh();
        // Whatever a pull did to the log is said once, even when it only skipped.
        if (outcome.kind === "pulled" && (outcome.applied.length > 0 || outcome.skipped.length > 0)) {
          landingCount.current += 1;
          setLanding({ id: landingCount.current, applied: outcome.applied, skipped: outcome.skipped });
        }
      });
    const onVisible = () => {
      if (document.visibilityState === "visible") void pull();
    };
    const onOnline = () => void pull();
    const timer = window.setInterval(onVisible, PULL_EVERY_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    // Delete account says so at once, before the session is read again: a peek whose answer
    // arrives in that gap must not write the account's expiries and counts back.
    const stopOnEnded = onAccountEnded(() => {
      stopped = true;
    });
    const stopListening =
      mode === "apply"
        ? onCopySynced((copied) =>
            void withLock(LOCK_NAME, async () => {
              if (!stopped) await ackSynced(deps, accountId, copied);
            }),
          )
        : () => undefined;
    pullNowRef.current = pull;
    void pull();
    return () => {
      stopped = true;
      pullNowRef.current = null;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      stopListening();
      stopOnEnded();
    };
  }, [mode, accountId, refresh, makeDeps]);


  const undo = useCallback(async () => {
    const deps = makeDeps();
    const shown = landing;
    if (!deps || !accountId || !shown || shown.applied.length === 0) return;
    const ids = shown.applied.map((item) => item.id);
    let undone = false;
    await withLock(LOCK_NAME, async () => {
      undone = await undoApplied(deps, accountId, ids);
    });
    // Only the toast that was clicked: a pull that finished while Desfazer waited for the lock
    // may have put a newer one up, and that one still needs its own Desfazer.
    if (undone) setLanding((current) => (current?.id === shown.id ? null : current));
  }, [makeDeps, accountId, landing]);

  const addBatch = useCallback(
    async (batchId: string) => {
      // Under the inbox lock, so a pull in flight finishes before the yes is written and cannot
      // write a stale record over it; the pull that follows then applies the batch.
      await withLock(LOCK_NAME, async () => {
        const current = loadInboxRecord();
        if (!current || current.accountId !== accountId) return;
        saveInboxRecord(confirmBatch(current, batchId));
      });
      await pullNowRef.current?.();
    },
    [accountId],
  );

  const [keyBusy, setKeyBusy] = useState(false);
  const keyBusyRef = useRef(false);
  const hideKey = useCallback(() => setRevealed(null), []);

  const makeKey = useCallback(async () => {
    if (!accountId || keyBusyRef.current) return false;
    keyBusyRef.current = true;
    setKeyBusy(true);
    try {
      // A rejection (offline, a server error, a stale action id) fails the same way.
      const result = await createAssistantKeyAction().catch(() => ({ ok: false as const }));
      if (!result.ok) return false;
      setRevealed({ accountId, key: result.key });
      setMadeFor(accountId);
      return true;
    } finally {
      keyBusyRef.current = false;
      setKeyBusy(false);
    }
  }, [accountId]);

  const dropKey = useCallback(async () => {
    if (!accountId || keyBusyRef.current) return false;
    keyBusyRef.current = true;
    setKeyBusy(true);
    try {
      const result = await revokeAssistantKeyAction().catch(() => ({ ok: false }));
      if (!result.ok) return false;
      setRevealed(null);
      setMadeFor(null);
      return true;
    } finally {
      keyBusyRef.current = false;
      setKeyBusy(false);
    }
  }, [accountId]);

  const discardHeld = useCallback(
    async (batchId: string) => {
      const deps = makeDeps();
      if (!deps || !accountId) return;
      await withLock(LOCK_NAME, async () => {
        await discardBatch(deps, accountId, batchId);
      });
    },
    [makeDeps, accountId],
  );

  const dismissLanding = useCallback(() => setLanding(null), []);

  const revealedKey = revealed && revealed.accountId === accountId ? revealed.key : null;
  const keyMade = madeFor !== null && madeFor === accountId;
  return {
    record,
    mode,
    landing,
    dismissLanding,
    revealedKey,
    hideKey,
    makeKey,
    dropKey,
    keyBusy,
    keyMade,
    undo,
    addBatch,
    discardHeld,
  };
}
