"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useDaybook } from "@/daybook/storage/store.tsx";
import {
  INBOX_LOCK_NAME,
  clearInboxRecord,
  forgetApplied,
  loadInboxRecord,
  saveInboxRecord,
} from "../inbox/record.ts";
import { deleteAccountAction } from "./actions.ts";
import { backupApi, fetchSession, type Session } from "./client.ts";
import { cloudBackupEnabled } from "./flag.ts";
import { clearLog, newRecord, phoneHasLog, planLink, type LinkPlan } from "./link.ts";
import {
  BACKUP_KEY,
  backupRecordSnapshot,
  clearBackupRecord,
  loadBackupRecord,
  recordFromSnapshot,
  saveBackupRecord,
  subscribeBackupRecord,
} from "./record.ts";
import { emitAccountEnded, emitCopySynced } from "./copy-events.ts";
import { withLock as withWebLock } from "./lock.ts";
import { restoreInto } from "./restore.ts";
import { createUploadScheduler } from "./scheduler.ts";
import { hashState, snapshotOf, summarizeSnapshot, type SnapshotSummary } from "./snapshot.ts";
import { loadSavedState, runUpload, type GetResult } from "./upload.ts";

const LOCK_NAME = "naptap.daybook.backup";

export type CloudPhase =
  | "off"
  | "loading"
  | "unreachable"
  | "signed-out"
  | "ask-copy"
  | "offer-restore"
  | "choose"
  | "linked";

export type CloudCopy = {
  phase: CloudPhase;
  /** The signed-in account, or null. The assistant inbox pulls and peeks for it. */
  accountId: string | null;
  email: string | null;
  /** The assistant key's creation time, or null when it has none (ADR 0002). */
  assistantKey: { createdAt: string } | null;
  /** The log has changes the backup does not have yet. */
  waiting: boolean;
  /** ISO time of the last upload, or null. */
  uploadedAt: string | null;
  /** The last upload did not go through; the next trigger tries again. */
  failed: boolean;
  /** Restoring did not work; nothing on the phone changed. */
  restoreFailed: boolean;
  /** This session restored the cloud copy onto an empty phone by itself, after sign-in. */
  autoRestored: boolean;
  /** A restore or a keep is in progress; the choice buttons are off until it ends. */
  working: boolean;
  /** Deleting the account did not work; the account and the cloud copy are still there. */
  deleteFailed: boolean;
  /** What the cloud copy holds, on the offer and choice screens. */
  server: SnapshotSummary | null;
  /** What this phone holds, on the choice screen. */
  phone: SnapshotSummary;
  /** Re-reads who is signed in, after a sign-in or sign-out. */
  refresh(): void;
  /** Link this phone and copy its log (the answer "Copy"). */
  copy(): void;
  /** Link this phone with an empty log (the answer "Start empty", already confirmed). */
  startEmpty(): void;
  /** Replace this phone's log with the cloud copy (confirmed when the phone has a log). */
  restore(): Promise<void>;
  /** Replace the cloud copy with this phone's log (already confirmed). */
  keepPhone(): Promise<void>;
  /** Delete the account and the cloud copy (already confirmed). The log on the phone stays. */
  deleteAccount(): Promise<void>;
};

// One upload at a time across the tabs of this phone (see withLock).
const withLock = (run: () => Promise<void>) => withWebLock(LOCK_NAME, run);

export function useCloudCopy(): CloudCopy {
  const { store, commit } = useDaybook();
  const enabled = cloudBackupEnabled();
  const [session, setSession] = useState<Session | "loading" | "unreachable">(
    enabled ? "loading" : "unreachable",
  );
  const recordText = useSyncExternalStore(subscribeBackupRecord, backupRecordSnapshot, () => null);
  const record = useMemo(() => recordFromSnapshot(recordText), [recordText]);
  const [plan, setPlan] = useState<LinkPlan | null>(null);
  // Asking the cloud copy what to do after sign-in did not work; the parent can try again.
  const [planFailed, setPlanFailed] = useState(false);
  // Bumped to run the plan again after a failure.
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [autoRestored, setAutoRestored] = useState(false);
  const [working, setWorking] = useState(false);
  const workingRef = useRef(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const signedIn = session !== "loading" && session !== "unreachable" && session.signedIn;
  const accountId = signedIn ? session.accountId : null;

  const refreshSession = useCallback(() => {
    if (!enabled) return;
    void fetchSession().then((next) => setSession(next ?? "unreachable"));
  }, [enabled]);

  // Also asks the cloud copy again what to do, when that was what failed. The plan runs again
  // only once the session is read, with the same render: it must not run for the account that
  // was signed in before (and discard the record the account that is signed in now has written).
  const refresh = useCallback(() => {
    if (!enabled) return;
    void fetchSession().then((next) => {
      setSession(next ?? "unreachable");
      setAttempt((n) => n + 1);
    });
  }, [enabled]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Whatever failed on the way in (the session, or the first look at the cloud copy) is tried
  // again when the parent comes back to the app or the network returns, not only on a tap.
  const retryable = enabled && (session === "unreachable" || planFailed);
  useEffect(() => {
    if (!retryable) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
    };
  }, [retryable, refresh]);

  // Puts the cloud copy on the phone. Called under the backup lock; takes the inbox lock, so a
  // pull in another tab is not in the middle of adding rows (its Save would land after this one
  // and put the old log back). With `onlyIfEmpty`, a log is never replaced unasked. That check
  // and the restore both run inside the commit recipe, on the log `commit` itself starts from:
  // when the saved log is missing or damaged, `commit` keeps the log this tab shows, and an
  // empty `loadSavedState()` must not let a restore throw that log away.
  const applyRestore = useCallback(
    async (
      account: string,
      server: Extract<GetResult, { kind: "ok" }>,
      onlyIfEmpty: boolean,
    ): Promise<"restored" | "phone-has-log" | "failed"> => {
      let outcome: "restored" | "phone-has-log" | "failed" = "failed";
      await withWebLock(INBOX_LOCK_NAME, async () => {
        let restored: ReturnType<typeof restoreInto> = null;
        const saved = commit((current) => {
          if (onlyIfEmpty && phoneHasLog(current)) {
            outcome = "phone-has-log";
            return current;
          }
          restored = restoreInto(current, server.body);
          return restored ?? current;
        });
        if (!saved || !restored) return;
        saveBackupRecord(newRecord(account, restored, server.version, new Date().toISOString()));
        // The rows the assistant inbox applied are gone with the old log, and the server
        // still holds them: forget them here so the next pull applies them again.
        const inbox = loadInboxRecord();
        if (inbox?.accountId === account) saveInboxRecord(forgetApplied(inbox));
        outcome = "restored";
      });
      return outcome;
    },
    [commit],
  );
  // `commit` changes every second; the sign-in effect must not run again for that.
  const applyRestoreRef = useRef(applyRestore);
  useEffect(() => {
    applyRestoreRef.current = applyRestore;
  }, [applyRestore]);

  // Signing in links the phone only after the parent's answer, except where nothing is at
  // stake. An empty phone and a cloud copy is the new-phone case: it is restored at once. Another account's record is discarded, never reused. Under the backup lock, like
  // every other write of the record.
  useEffect(() => {
    if (!accountId) return;
    let cancelled = false;
    void withWebLock(LOCK_NAME, async () => {
      if (cancelled) return;
      const saved = loadBackupRecord();
      if (saved?.accountId === accountId) return;
      if (saved) clearBackupRecord();
      // A notice from another account's sign-in does not carry over.
      setAutoRestored(false);
      const server = await backupApi.get(accountId);
      if (cancelled) return;
      const next = planLink(loadSavedState(), server);
      if (!next) {
        // Nothing to plan from: say so, with a way to try again. If the session is gone, the
        // look at who is signed in takes over (it does not run this plan again by itself).
        setPlanFailed(true);
        if (server.kind === "unauthorized") refreshSession();
        return;
      }
      if (next.kind === "link-empty") saveBackupRecord(newRecord(accountId, loadSavedState()));
      if (next.kind === "link-same") {
        saveBackupRecord(newRecord(accountId, loadSavedState(), next.version, new Date().toISOString()));
      }
      setPlanFailed(false);
      if (next.kind === "offer-restore" && server.kind === "ok") {
        const outcome = await applyRestoreRef.current(accountId, server, true);
        if (cancelled) return;
        if (outcome === "restored") {
          setAutoRestored(true);
          setPlan(null);
          return;
        }
        // The parent logged something while the copy was on its way: theirs to choose.
        if (outcome === "phone-has-log") {
          askedAgainst.current = backupRecordSnapshot();
          setPlan({ kind: "choose", server: server.summary });
          return;
        }
        // The copy could not be put on the phone: the offer stays, its button is the retry.
        setRestoreFailed(true);
      }
      askedAgainst.current = backupRecordSnapshot();
      setPlan(next);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId, attempt, refreshSession]);

  const linked = accountId !== null && record !== null && record.accountId === accountId;
  const choosing = plan?.kind === "choose" || plan?.kind === "offer-restore";
  const scheduler = useRef<ReturnType<typeof createUploadScheduler> | null>(null);
  // The record as stored (null: none) when the screen put its question. Copy, Start empty,
  // Restore and Keep each answer that question, so each is good only while the stored record
  // is still the one the question was asked against.
  const askedAgainst = useRef<string | null>(null);

  // While the parent has a choice to make, nothing is uploaded.
  useEffect(() => {
    if (!linked || !accountId || choosing) return;
    const upload = createUploadScheduler(() =>
      withLock(async () => {
        const outcome = await runUpload(
          {
            api: backupApi,
            loadState: loadSavedState,
            loadRecord: () => loadBackupRecord(),
            saveRecord: (next) => void saveBackupRecord(next),
            now: () => new Date(),
            synced: emitCopySynced,
          },
          accountId,
        );
        setFailed(outcome.kind === "failed");
        if (outcome.kind === "signed-out") refresh();
        // "superseded": another tab wrote the record while the request was out; its write stands.
        if (outcome.kind === "choice") {
          askedAgainst.current = backupRecordSnapshot();
          setPlan({ kind: "choose", server: outcome.server });
        }
      }),
    );
    scheduler.current = upload;
    const onVisible = () => {
      if (document.visibilityState === "visible") upload.foreground();
    };
    const onOnline = () => upload.foreground();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    // A phone linked with "Copy" has nothing uploaded yet: do not make the parent wait.
    if (loadBackupRecord()?.uploadedHash == null) upload.foreground();
    else upload.changed();
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      upload.stop();
      scheduler.current = null;
    };
  }, [linked, accountId, choosing, refresh]);

  // The hash covers the baby, types and entries only, so a language change is not "waiting".
  const hash = useMemo(
    () => (linked ? hashState(store) : null),
    [linked, store],
  );
  const waiting = linked && record !== null && hash !== record.uploadedHash;

  useEffect(() => {
    if (waiting) scheduler.current?.changed();
  }, [waiting, hash]);

  // Every write of the record goes under the backup lock, the lock an upload holds from the read
  // of the record to its answer: a PUT that comes back 409 from another tab cannot then write
  // its older copy of the record over what is written here. When both locks are needed the
  // backup lock is taken first, then the inbox lock.
  //
  // The tap was made on a screen that may be older than the stored record: another tab can have
  // answered the same question (linked, restored, kept) or signed into another account since.
  // Read at write time, under the lock: when the record is no longer the one the question was
  // asked against, nothing is written, the screen follows what is stored, and the parent sees
  // where things stand. True when the answer may go ahead.
  const stillAsked = useCallback((): boolean => {
    if (backupRecordSnapshot() === askedAgainst.current) return true;
    setPlan(null);
    // Linked here by the other tab: the linked screen is the answer. Otherwise (another
    // account, or unlinked) who is signed in and what to ask are worked out again.
    if (loadBackupRecord()?.accountId !== accountId) refresh();
    return false;
  }, [accountId, refresh]);

  const copy = useCallback(() => {
    if (!accountId) return;
    void withWebLock(LOCK_NAME, async () => {
      if (!stillAsked()) return;
      saveBackupRecord(newRecord(accountId, null));
      setPlan(null);
    });
  }, [accountId, stillAsked]);

  const startEmpty = useCallback(() => {
    if (!accountId) return;
    void withWebLock(LOCK_NAME, async () => {
      // Clearing the log is not undone: only if nobody has answered since the question.
      if (!stillAsked()) return;
      let cleared = loadSavedState();
      const saved = commit((current) => (cleared = clearLog(current)));
      if (!saved) return;
      saveBackupRecord(newRecord(accountId, cleared));
      setPlan(null);
    });
  }, [accountId, commit, stillAsked]);

  // Restore and keep each read the backup, then write; two at once would stamp a
  // snapshot the other one has already replaced. One at a time.
  const exclusive = useCallback(async (action: () => Promise<void>) => {
    if (workingRef.current) return;
    workingRef.current = true;
    setWorking(true);
    setRestoreFailed(false);
    try {
      await action();
    } finally {
      workingRef.current = false;
      setWorking(false);
    }
  }, []);

  // The screen the parent tapped on: the offer is shown only while this tab's log is empty
  // (see `phase`). Once it shows the choice, Restaurar a cópia was confirmed and restores.
  const offered = plan?.kind === "offer-restore" && !phoneHasLog(store);
  const restore = useCallback(
    () =>
      exclusive(() =>
        withWebLock(LOCK_NAME, async () => {
          if (!accountId) return;
          const server = await backupApi.get(accountId);
          if (server.kind !== "ok") {
            setRestoreFailed(true);
            return;
          }
          if (!stillAsked()) return;
          // The offer was made to an empty phone. If the parent logged something since,
          // restoring would throw it away unasked: it becomes the choice screen.
          const outcome = await applyRestore(accountId, server, offered);
          if (outcome === "phone-has-log") {
            setPlan({ kind: "choose", server: server.summary });
            return;
          }
          if (outcome === "failed") {
            setRestoreFailed(true);
            return;
          }
          setPlan(null);
        }),
      ),
    [accountId, applyRestore, exclusive, offered, stillAsked],
  );

  const keepPhone = useCallback(
    () =>
      exclusive(() =>
        withWebLock(LOCK_NAME, async () => {
          if (!accountId) return;
          const server = await backupApi.get(accountId);
          if (server.kind !== "ok" && server.kind !== "none") {
            setRestoreFailed(true);
            return;
          }
          if (!stillAsked()) return;
          // The next upload starts from the backup's current version, so it replaces it.
          saveBackupRecord(newRecord(accountId, null, server.kind === "ok" ? server.version : 0));
          setPlan(null);
        }),
      ),
    [accountId, exclusive, stillAsked],
  );

  // Through `exclusive`, so it cannot run while a restore or keep is writing the record.
  const deleteAccount = useCallback(
    () =>
      exclusive(async () => {
        // The notice of the attempt before this one goes now.
        setDeleteFailed(false);
        // A rejection (offline, a server error, a stale action id) fails the same way.
        const result = await deleteAccountAction().catch(() => ({ ok: false }));
        if (!result.ok) {
          setDeleteFailed(true);
          return;
        }
        setAutoRestored(false);
        // At once, not behind the lock: a peek whose answer arrives in the gap must not write.
        emitAccountEnded();
        // The server action does not touch the record, so only the clearing waits for an upload
        // that is in flight (its late answer is dropped: the record is gone).
        await withWebLock(LOCK_NAME, async () => clearBackupRecord());
        setPlan(null);
        refreshSession();
        // The inbox record goes last, under the inbox lock and with the backup lock released
        // (backup first, then inbox, never held together here). A peek in another tab holds that
        // lock across its GET and writes the record when the answer arrives, because nothing
        // tells it the account is gone: waiting for it, the clear comes after that write.
        await withWebLock(INBOX_LOCK_NAME, async () => clearInboxRecord());
      }),
    [exclusive, refreshSession],
  );

  // Another tab of this phone deleted the account or unlinked the phone: look again at who
  // is signed in, or this tab would wait for an answer that never comes.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === BACKUP_KEY && event.newValue === null) refresh();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refresh]);

  let phase: CloudPhase;
  if (!enabled) phase = "off";
  else if (session === "loading") phase = "loading";
  else if (session === "unreachable") phase = "unreachable";
  else if (!session.signedIn) phase = "signed-out";
  else if (plan?.kind === "choose") phase = "choose";
  // The offer is for an empty phone: once the parent logs something, it is a choice.
  else if (plan?.kind === "offer-restore") phase = phoneHasLog(store) ? "choose" : "offer-restore";
  else if (linked) phase = "linked";
  else if (planFailed) phase = "unreachable";
  else if (plan?.kind === "ask-copy") phase = "ask-copy";
  else phase = "loading";

  return {
    phase,
    accountId,
    email: signedIn ? session.email : null,
    assistantKey: signedIn ? session.assistantKey : null,
    waiting,
    uploadedAt: record?.uploadedAt ?? null,
    failed,
    restoreFailed,
    autoRestored,
    working,
    deleteFailed,
    server: plan?.kind === "choose" || plan?.kind === "offer-restore" ? plan.server : null,
    phone: summarizeSnapshot(snapshotOf(store)),
    refresh,
    copy,
    startEmpty,
    restore,
    keepPhone,
    deleteAccount,
  };
}
