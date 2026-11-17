"use client";

import { useCallback, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { changed } from "@/naptap/domain/change.ts";
import type { LogState } from "@/naptap/domain/types.ts";
import type { useLog } from "@/naptap/storage/store.tsx";
import { INBOX_LOCK_NAME, clearInboxRecord } from "../inbox/record.ts";
import { deleteAccountAction } from "./actions.ts";
import { backupApi } from "./client.ts";
import {
  afterRestore,
  answerStands,
  askedVersionOf,
  copyRecord,
  keepAnswer,
  startEmptyRecord,
  type RestoreOutcome,
} from "./answers.ts";
import { emitAccountEnded } from "./copy-events.ts";
import { clearLog, phoneHasLog, type LinkPlan } from "./link.ts";
import { withLock as withWebLock } from "./lock.ts";
import {
  BACKUP_LOCK_NAME,
  backupRecordSnapshot,
  clearBackupRecord,
  loadBackupRecord,
  saveBackupRecord,
} from "./record.ts";
import { loadSavedState, type GetResult } from "./upload.ts";

/** The answers that wait on the server, one at a time. */
export type Answer = "restore" | "keep" | "delete";

/**
 * How the last of them went, for the account it was made for. The sign-in's own restore of an
 * empty phone counts as "restore": when it fails, the offer's Restaurar is its retry.
 */
export type LastAnswer = { accountId: string; answer: Answer; state: "loading" | "ok" | "error" };

/** What the answers share with the hook that follows the session and the link plan. */
export type AnswerContext = {
  accountId: string | null;
  store: LogState;
  commit: ReturnType<typeof useLog>["commit"];
  plan: LinkPlan | null;
  setPlan: Dispatch<SetStateAction<LinkPlan | null>>;
  /** The record as stored when the screen put its question (see useCloudCopy). */
  askedAgainst: MutableRefObject<string | null>;
  refresh(): void;
  refreshSession(): void;
  applyRestore(
    account: string,
    server: Extract<GetResult, { kind: "ok" }>,
    onlyIfEmpty: boolean,
  ): Promise<RestoreOutcome>;
  setLastAnswer: Dispatch<SetStateAction<LastAnswer | null>>;
  setAutoRestored: Dispatch<SetStateAction<boolean>>;
};

/**
 * The parent's answers on the cloud copy screens: Copy, Start empty, Restore, Keep and Delete
 * account. Each re-reads, under the lock, what its question was about before it writes.
 */
export function useCloudAnswers({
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
}: AnswerContext) {
  // The choice screen Keep put again because the cloud copy moved. The notice shows while that
  // is still the plan, so any other plan, or the next answer, takes it away.
  const [movedPlan, setMovedPlan] = useState<LinkPlan | null>(null);
  const workingRef = useRef(false);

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
    if (answerStands(askedAgainst.current, backupRecordSnapshot())) return true;
    setPlan(null);
    // Linked here by the other tab: the linked screen is the answer. Otherwise (another
    // account, or unlinked) who is signed in and what to ask are worked out again.
    if (loadBackupRecord()?.accountId !== accountId) refresh();
    return false;
  }, [accountId, askedAgainst, refresh, setPlan]);

  const copy = useCallback(() => {
    if (!accountId) return;
    void withWebLock(BACKUP_LOCK_NAME, async () => {
      if (!stillAsked()) return;
      saveBackupRecord(copyRecord(accountId));
      setPlan(null);
    });
  }, [accountId, setPlan, stillAsked]);

  const startEmpty = useCallback(() => {
    if (!accountId) return;
    void withWebLock(BACKUP_LOCK_NAME, async () => {
      // Clearing the log is not undone: only if nobody has answered since the question.
      if (!stillAsked()) return;
      let cleared = loadSavedState();
      // Start empty clears the log whatever it holds: always a change.
      const outcome = commit((current) => changed((cleared = clearLog(current))));
      if (outcome.how !== "saved") return;
      saveBackupRecord(startEmptyRecord(accountId, cleared));
      setPlan(null);
    });
  }, [accountId, commit, setPlan, stillAsked]);

  // Restore and keep each read the backup, then write; two at once would stamp a
  // snapshot the other one has already replaced. One at a time. The answer is loading while it
  // runs and is settled in `finally`: failed when the action said so or threw, ok otherwise
  // (an answer that stood down because another tab answered first did not fail).
  const exclusive = useCallback(
    async (answer: Answer, action: (fail: () => void) => Promise<void>) => {
      if (!accountId || workingRef.current) return;
      workingRef.current = true;
      setLastAnswer({ accountId, answer, state: "loading" });
      setMovedPlan(null);
      let failed = false;
      let finished = false;
      try {
        await action(() => (failed = true));
        finished = true;
      } finally {
        workingRef.current = false;
        setLastAnswer({ accountId, answer, state: finished && !failed ? "ok" : "error" });
      }
    },
    [accountId, setLastAnswer],
  );

  // The screen the parent tapped on: the offer is shown only while this tab's log is empty
  // (see `phase`). Once it shows the choice, Restaurar a cópia was confirmed and restores.
  const offered = plan?.kind === "offer-restore" && !phoneHasLog(store);
  const restore = useCallback(
    () =>
      exclusive("restore", (fail) =>
        withWebLock(BACKUP_LOCK_NAME, async () => {
          if (!accountId) return;
          const server = await backupApi.get(accountId);
          if (server.kind !== "ok") {
            fail();
            return;
          }
          if (!stillAsked()) return;
          // The offer was made to an empty phone. If the parent logged something since,
          // restoring would throw it away unasked: it becomes the choice screen.
          const after = afterRestore(await applyRestore(accountId, server, offered), server);
          if (after.kind === "choose") setPlan(after.plan);
          else if (after.kind === "failed") fail();
          else setPlan(null);
        }),
      ),
    [accountId, applyRestore, exclusive, offered, setPlan, stillAsked],
  );

  const askedVersion = askedVersionOf(plan);
  const keepPhone = useCallback(
    () =>
      exclusive("keep", (fail) =>
        withWebLock(BACKUP_LOCK_NAME, async () => {
          if (!accountId) return;
          const server = await backupApi.get(accountId);
          const answer = keepAnswer(accountId, askedVersion, server);
          if (answer.kind === "failed") {
            fail();
            return;
          }
          if (!stillAsked()) return;
          if (answer.kind === "ask-again") {
            setPlan(answer.plan);
            setMovedPlan(answer.plan);
            return;
          }
          saveBackupRecord(answer.record);
          setPlan(null);
        }),
      ),
    [accountId, askedVersion, exclusive, setPlan, stillAsked],
  );

  // Through `exclusive`, so it cannot run while a restore or keep is writing the record.
  const deleteAccount = useCallback(
    () =>
      exclusive("delete", async (fail) => {
        // A rejection (offline, a server error, a stale action id) fails the same way.
        const result = await deleteAccountAction().catch(() => ({ ok: false }));
        if (!result.ok) {
          fail();
          return;
        }
        setAutoRestored(false);
        // At once, not behind the lock: a peek whose answer arrives in the gap must not write.
        emitAccountEnded();
        // The server action does not touch the record, so only the clearing waits for an upload
        // that is in flight (its late answer is dropped: the record is gone).
        await withWebLock(BACKUP_LOCK_NAME, async () => clearBackupRecord());
        setPlan(null);
        refreshSession();
        // The inbox record goes last, under the inbox lock and with the backup lock released
        // (backup first, then inbox, never held together here). A peek in another tab holds that
        // lock across its GET and writes the record when the answer arrives, because nothing
        // tells it the account is gone: waiting for it, the clear comes after that write.
        await withWebLock(INBOX_LOCK_NAME, async () => clearInboxRecord());
      }),
    [exclusive, refreshSession, setAutoRestored, setPlan],
  );

  return { movedPlan, copy, startEmpty, restore, keepPhone, deleteAccount };
}
