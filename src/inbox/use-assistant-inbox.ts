"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { onAccountEnded, onCopySynced } from "../backup/copy-events.ts";
import { withLock } from "../backup/lock.ts";
import { loadBackupRecord } from "../backup/record.ts";
import type { CloudCopy } from "../backup/use-cloud-copy.ts";
import { loadDaybook } from "../daybook/storage.ts";
import { useDaybook } from "../daybook/store.tsx";
import { assistantInboxEnabled } from "./flag.ts";
import { inboxApi } from "./client.ts";
import { ackSynced, runPull, type PullDeps, type PullOutcome } from "./pull.ts";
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

export type AssistantInbox = {
  /** What this phone remembers about the inbox, for the signed-in account; null if nothing. */
  record: InboxRecord | null;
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

  const { accountId, phase, refresh } = cloud;
  const mode = !assistantInboxEnabled() || !accountId
    ? "off"
    : phase === "linked"
      ? "apply"
      : phase === "ask-copy" || phase === "offer-restore" || phase === "choose"
        ? "peek"
        : "off";

  useEffect(() => {
    if (mode === "off" || !accountId) return;
    let stopped = false;
    const deps: PullDeps = {
      api: inboxApi,
      loadState() {
        const saved = loadDaybook();
        return saved.recovered || recoveredRef.current ? null : saved.state;
      },
      commit: (recipe, options) => commitRef.current(recipe, options),
      loadRecord: () => loadInboxRecord(),
      saveRecord: (next) => void saveInboxRecord(next),
      // A pull that outlives the link (sign-out elsewhere, a deleted account) writes nothing:
      // nothing to the record, and no row to the log. Once this effect is torn down (the
      // account changed or went away) it is over, whichever mode it ran in.
      active: () => !stopped && (mode === "peek" || loadBackupRecord()?.accountId === accountId),
      now: () => new Date(),
    };
    const pull = () =>
      withLock(LOCK_NAME, async () => {
        if (stopped) return;
        const outcome: PullOutcome = await runPull(deps, accountId, mode);
        if (outcome.kind === "signed-out") refresh();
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
    void pull();
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      stopListening();
      stopOnEnded();
    };
  }, [mode, accountId, refresh]);

  return { record };
}
