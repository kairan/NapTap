"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { clearLog, newRecord, planLink, type LinkPlan } from "./link.ts";
import { useDaybook } from "../daybook/store.tsx";
import { backupApi, fetchSession, type Session } from "./client.ts";
import { cloudBackupEnabled } from "./flag.ts";
import {
  backupRecordSnapshot,
  clearBackupRecord,
  loadBackupRecord,
  recordFromSnapshot,
  saveBackupRecord,
  subscribeBackupRecord,
} from "./record.ts";
import { createUploadScheduler } from "./scheduler.ts";
import { hashState } from "./snapshot.ts";
import { loadSavedState, runUpload } from "./upload.ts";

const LOCK_NAME = "naptap.daybook.backup";

export type CloudPhase =
  | "off"
  | "loading"
  | "unreachable"
  | "signed-out"
  | "ask-copy"
  // The server already has a backup. Restoring or choosing comes in a later step.
  | "needs-choice"
  | "linked";

export type CloudCopy = {
  phase: CloudPhase;
  email: string | null;
  /** The log has changes the backup does not have yet. */
  waiting: boolean;
  /** ISO time of the last upload, or null. */
  uploadedAt: string | null;
  /** The last upload did not go through; the next trigger tries again. */
  failed: boolean;
  /** Re-reads who is signed in, after a sign-in or sign-out. */
  refresh(): void;
  /** Link this phone and copy its log (the answer "Copy"). */
  copy(): void;
  /** Link this phone with an empty log (the answer "Start empty", already confirmed). */
  startEmpty(): void;
};

// One upload at a time across the tabs of this phone. A tab that finds the lock busy waits
// for its turn instead of skipping: the upload reads the saved log when it runs, so the
// newest change is never left behind because the other tab closed first.
async function withLock(run: () => Promise<void>): Promise<void> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return run();
  await locks.request(LOCK_NAME, run);
}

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
  const accountId = session !== "loading" && session !== "unreachable" && session.signedIn
    ? session.accountId
    : null;

  const refresh = useCallback(() => {
    if (!enabled) return;
    void fetchSession().then((next) => setSession(next ?? "unreachable"));
  }, [enabled]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Signing in to another account unlinks the phone; so does a first sign-in.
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
      setPlan(next);
    });
    return () => {
      cancelled = true;
    };
  }, [accountId]);

  const linked = accountId !== null && record !== null && record.accountId === accountId;
  const scheduler = useRef<ReturnType<typeof createUploadScheduler> | null>(null);

  useEffect(() => {
    if (!linked || !accountId) return;
    const upload = createUploadScheduler(() =>
      withLock(async () => {
        const outcome = await runUpload(
          {
            api: backupApi,
            loadState: loadSavedState,
            loadRecord: () => loadBackupRecord(),
            saveRecord: (next) => saveBackupRecord(next),
            now: () => new Date(),
          },
          accountId,
        );
        setFailed(outcome.kind === "failed");
        if (outcome.kind === "signed-out") refresh();
        if (outcome.kind === "choice") setPlan({ kind: "server-has-backup" });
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
  }, [linked, accountId, refresh]);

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

  let phase: CloudPhase;
  if (!enabled) phase = "off";
  else if (session === "loading") phase = "loading";
  else if (session === "unreachable") phase = "unreachable";
  else if (!session.signedIn) phase = "signed-out";
  else if (linked) phase = plan?.kind === "server-has-backup" ? "needs-choice" : "linked";
  else if (plan?.kind === "ask-copy") phase = "ask-copy";
  else if (plan?.kind === "server-has-backup") phase = "needs-choice";
  else phase = "loading";

  return {
    phase,
    email: session !== "loading" && session !== "unreachable" && session.signedIn ? session.email : null,
    waiting,
    uploadedAt: record?.uploadedAt ?? null,
    failed,
    refresh,
    copy,
    startEmpty,
  };
}
