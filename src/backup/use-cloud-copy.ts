"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useDaybook } from "../daybook/store.tsx";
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
import { loadSavedState, runUpload } from "./upload.ts";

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
  const [failed, setFailed] = useState(false);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [working, setWorking] = useState(false);
  const workingRef = useRef(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const signedIn = session !== "loading" && session !== "unreachable" && session.signedIn;
  const accountId = signedIn ? session.accountId : null;

  const refresh = useCallback(() => {
    if (!enabled) return;
    void fetchSession().then((next) => setSession(next ?? "unreachable"));
  }, [enabled]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Signing in links the phone only after the parent's answer, except where nothing is at
  // stake. Another account's record is discarded, never reused.
  useEffect(() => {
    if (!accountId) return;
    const saved = loadBackupRecord();
    if (saved?.accountId === accountId) return;
    if (saved) clearBackupRecord();
    let cancelled = false;
    void backupApi.get().then((server) => {
      if (cancelled) return;
      const next = planLink(loadSavedState(), server);
      if (next?.kind === "link-empty") saveBackupRecord(newRecord(accountId, loadSavedState()));
      if (next?.kind === "link-same") {
        saveBackupRecord(newRecord(accountId, loadSavedState(), next.version, new Date().toISOString()));
      }
      setPlan(next);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  const linked = accountId !== null && record !== null && record.accountId === accountId;
  const choosing = plan?.kind === "choose" || plan?.kind === "offer-restore";
  const scheduler = useRef<ReturnType<typeof createUploadScheduler> | null>(null);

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
        if (outcome.kind === "choice") setPlan({ kind: "choose", server: outcome.server });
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

  const copy = useCallback(() => {
    if (!accountId) return;
    saveBackupRecord(newRecord(accountId, null));
    setPlan(null);
  }, [accountId]);

  const startEmpty = useCallback(() => {
    if (!accountId) return;
    const cleared = clearLog(loadSavedState());
    if (!commit(() => cleared)) return;
    saveBackupRecord(newRecord(accountId, cleared));
    setPlan(null);
  }, [accountId, commit]);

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

  const restore = useCallback(
    () =>
      exclusive(async () => {
        if (!accountId) return;
        const server = await backupApi.get();
        if (server.kind !== "ok") {
          setRestoreFailed(true);
          return;
        }
        // The offer was made to an empty phone. If the parent logged something since,
        // restoring would throw it away unasked: it becomes the choice screen.
        if (plan?.kind === "offer-restore" && phoneHasLog(loadSavedState())) {
          setPlan({ kind: "choose", server: server.summary });
          return;
        }
        // Under the inbox lock, so a pull in another tab is not in the middle of adding rows (its
        // Save would land after this one and put the old log back).
        let restoredOk = false;
        await withWebLock(INBOX_LOCK_NAME, async () => {
          const restored = restoreInto(loadSavedState(), server.body);
          if (!restored || !commit(() => restored)) return;
          saveBackupRecord(
            newRecord(accountId, restored, server.version, new Date().toISOString()),
          );
          // The rows the assistant inbox applied are gone with the old log, and the server
          // still holds them: forget them here so the next pull applies them again.
          const inbox = loadInboxRecord();
          if (inbox?.accountId === accountId) saveInboxRecord(forgetApplied(inbox));
          restoredOk = true;
        });
        if (!restoredOk) {
          setRestoreFailed(true);
          return;
        }
        setPlan(null);
      }),
    [accountId, commit, exclusive, plan],
  );

  const keepPhone = useCallback(
    () =>
      exclusive(async () => {
        if (!accountId) return;
        const server = await backupApi.get();
        if (server.kind !== "ok" && server.kind !== "none") {
          setRestoreFailed(true);
          return;
        }
        // The next upload starts from the backup's current version, so it replaces it.
        saveBackupRecord(newRecord(accountId, null, server.kind === "ok" ? server.version : 0));
        setPlan(null);
      }),
    [accountId, exclusive],
  );

  // Through `exclusive`, so it cannot run while a restore or keep is writing the record.
  const deleteAccount = useCallback(
    () =>
      exclusive(async () => {
        setDeleteFailed(false);
        // A rejection (offline, a server error, a stale action id) fails the same way.
        const result = await deleteAccountAction().catch(() => ({ ok: false }));
        if (!result.ok) {
          setDeleteFailed(true);
          return;
        }
        emitAccountEnded();
        clearBackupRecord();
        clearInboxRecord();
        setPlan(null);
        refresh();
      }),
    [exclusive, refresh],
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
