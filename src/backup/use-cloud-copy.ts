"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { changed, unchanged } from "@/naptap/domain/change.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import {
  INBOX_LOCK_NAME,
  forgetApplied,
  loadInboxRecord,
  saveInboxRecord,
} from "../inbox/record.ts";
import { backupApi, fetchSession, type Session } from "./client.ts";
import { cloudBackupEnabled } from "./flag.ts";
import { phaseOf, type CloudPhase } from "./phase.ts";
import {
  afterRestore,
  recordForPlan,
  restoreOutcome,
  restoreStep,
  type RestoreOutcome,
  type RestoreStep,
} from "./answers.ts";
import { newRecord, phoneHasLog, planLink, type LinkPlan } from "./link.ts";
import {
  BACKUP_KEY,
  BACKUP_LOCK_NAME,
  backupRecordSnapshot,
  clearBackupRecord,
  loadBackupRecord,
  recordFromSnapshot,
  saveBackupRecord,
  subscribeBackupRecord,
} from "./record.ts";
import { emitCopySynced } from "./copy-events.ts";
import { withLock as withWebLock } from "./lock.ts";
import { createUploadScheduler } from "./scheduler.ts";
import { hashState, snapshotOf, summarizeSnapshot, type SnapshotSummary } from "./snapshot.ts";
import { loadSavedState, runUpload, type GetResult } from "./upload.ts";
import { useCloudAnswers, type Answer, type LastAnswer } from "./use-cloud-answers.ts";
import { useSignIn, type SignInState } from "./use-sign-in.ts";
import { idle, loading, type Remote } from "@/naptap/domain/remote.ts";

export type { CloudPhase };

export type CloudCopy = {
  /** Which Conta screen to show, once the session and the first look at the cloud copy are read. */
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
  /** This session restored the cloud copy onto an empty phone by itself, after sign-in. */
  autoRestored: boolean;
  /**
   * Restore, Keep or Delete account: loading while one is out (the answer buttons are off until it
   * ends), and failed, naming which, when it did not work. Nothing changed then; the button that
   * asked is the retry, and it runs the failure's `retry`.
   */
  answer: Remote<Answer, Answer>;
  /** Keep found the cloud copy changed since the choice screen was put, and asked again. */
  copyMoved: boolean;
  /** What the cloud copy holds, on the offer and choice screens. */
  server: SnapshotSummary | null;
  /** What this phone holds, on the choice screen. */
  phone: SnapshotSummary;
  /** Re-reads who is signed in, after a sign-in or sign-out. */
  refresh(): Promise<Session | null>;
  /** Sign-in form state and in-flight actions, held above Conta so leaving mid-call survives. */
  signIn: SignInState;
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
const withLock = (run: () => Promise<void>) => withWebLock(BACKUP_LOCK_NAME, run);

export function useCloudCopy(): CloudCopy {
  const { store, commit } = useLog();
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
  const [lastAnswer, setLastAnswer] = useState<LastAnswer | null>(null);
  const [autoRestored, setAutoRestored] = useState(false);
  const signedIn = session !== "loading" && session !== "unreachable" && session.signedIn;
  const accountId = signedIn ? session.accountId : null;
  // A finished answer from before a sign-out, or for another account, is over. One still out
  // stays: its buttons stay off until it settles, whoever is signed in by then.
  const shownAnswer = lastAnswer?.state === "loading" || lastAnswer?.accountId === accountId ? lastAnswer : null;
  if (lastAnswer !== null && shownAnswer === null) setLastAnswer(null);

  const refreshSession = useCallback(() => {
    if (!enabled) return;
    void fetchSession().then((next) => setSession(next ?? "unreachable"));
  }, [enabled]);

  // Also asks the cloud copy again what to do, when that was what failed. The plan runs again
  // only once the session is read, with the same render: it must not run for the account that
  // was signed in before (and discard the record the account that is signed in now has written).
  const refresh = useCallback(async (): Promise<Session | null> => {
    if (!enabled) return null;
    const next = await fetchSession();
    setSession(next ?? "unreachable");
    setAttempt((n) => n + 1);
    return next;
  }, [enabled]);

  const signIn = useSignIn(refresh, signedIn);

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
    ): Promise<RestoreOutcome> => {
      let outcome: RestoreOutcome = "failed";
      await withWebLock(INBOX_LOCK_NAME, async () => {
        const taken: { step: RestoreStep | null } = { step: null };
        const saved =
          commit((current) => {
            taken.step = restoreStep(current, server.body, onlyIfEmpty);
            return taken.step.kind === "restored" ? changed(taken.step.next) : unchanged;
          }).how === "saved";
        outcome = restoreOutcome(taken.step, saved);
        if (taken.step?.kind !== "restored" || !saved) return;
        saveBackupRecord(newRecord(account, taken.step.next, server.version, new Date().toISOString()));
        // The rows the assistant inbox applied are gone with the old log, and the server
        // still holds them: forget them here so the next pull applies them again.
        const inbox = loadInboxRecord();
        if (inbox?.accountId === account) saveInboxRecord(forgetApplied(inbox));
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
    void withWebLock(BACKUP_LOCK_NAME, async () => {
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
      const linkedNow = recordForPlan(accountId, loadSavedState(), next, new Date().toISOString());
      if (linkedNow) saveBackupRecord(linkedNow);
      setPlanFailed(false);
      if (next.kind === "offer-restore" && server.kind === "ok") {
        const outcome = await applyRestoreRef.current(accountId, server, true);
        if (cancelled) return;
        const after = afterRestore(outcome, server);
        if (after.kind === "done") {
          setAutoRestored(true);
          setPlan(null);
          return;
        }
        if (after.kind === "choose") {
          askedAgainst.current = backupRecordSnapshot();
          setPlan(after.plan);
          return;
        }
        // The copy could not be put on the phone: the offer stays, its button is the retry.
        setLastAnswer({ accountId, answer: "restore", state: "error" });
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
          setPlan({ kind: "choose", server: outcome.server, version: outcome.version });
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

  // The hash covers the types and entries only, so a language change or a new baby name is not "waiting".
  const hash = useMemo(
    () => (linked ? hashState(store) : null),
    [linked, store],
  );
  const waiting = linked && record !== null && hash !== record.uploadedHash;

  useEffect(() => {
    if (waiting) scheduler.current?.changed();
  }, [waiting, hash]);

  const answers = useCloudAnswers({
    accountId,
    store,
    commit,
    plan,
    setPlan,
    askedAgainst,
    refresh,
    refreshSession,
    applyRestore,
    setLastAnswer,
    setAutoRestored,
  });

  const { restore, keepPhone, deleteAccount } = answers;
  const retryAnswer = useCallback(() => {
    if (shownAnswer?.answer === "restore") void restore();
    else if (shownAnswer?.answer === "keep") void keepPhone();
    else if (shownAnswer?.answer === "delete") void deleteAccount();
  }, [shownAnswer, restore, keepPhone, deleteAccount]);
  // Literals, not ok() or failedWith(retryAnswer): the React compiler takes handing that
  // callback to a function during render for a read of the ref the answers close over.
  const answer: Remote<Answer, Answer> =
    shownAnswer === null
      ? idle
      : shownAnswer.state === "loading"
        ? loading
        : shownAnswer.state === "ok"
          ? { kind: "ok", value: shownAnswer.answer }
          : { kind: "error", error: shownAnswer.answer, retry: retryAnswer };

  // Another tab of this phone deleted the account or unlinked the phone: look again at who
  // is signed in, or this tab would wait for an answer that never comes.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === BACKUP_KEY && event.newValue === null) refresh();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refresh]);

  const phase = phaseOf({
    enabled,
    session,
    plan,
    phoneHasLog: phoneHasLog(store),
    linked,
    planFailed,
    retry: refresh,
  });

  return {
    phase,
    accountId,
    email: signedIn ? session.email : null,
    assistantKey: signedIn ? session.assistantKey : null,
    waiting,
    uploadedAt: record?.uploadedAt ?? null,
    failed,
    autoRestored,
    answer,
    copyMoved: plan !== null && plan === answers.movedPlan,
    server: plan?.kind === "choose" || plan?.kind === "offer-restore" ? plan.server : null,
    phone: summarizeSnapshot(snapshotOf(store)),
    refresh,
    signIn,
    copy: answers.copy,
    startEmpty: answers.startEmpty,
    restore,
    keepPhone,
    deleteAccount,
  };
}
