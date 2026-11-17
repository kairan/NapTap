"use client";

import { useState } from "react";
import type { CloudCopy } from "../backup/use-cloud-copy.ts";
import { fill, t } from "../naptap/i18n.ts";
import { formatClock, formatDayStamp } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import type { Remote } from "@/naptap/domain/remote.ts";
import { useAssistantInboxState } from "./assistant-inbox.tsx";
import { describeOutcome } from "./describe.ts";
import { assistantInboxEnabled } from "./flag.ts";
import type { KeyCall } from "./use-assistant-inbox.ts";

/**
 * The assistant group inside the Cloud copy group on Conta (ADR 0002): the key (made once,
 * shown once, one per account, revocable), a line when items wait for a phone that is not
 * linked yet, the oversized batches that wait on a yes, and what the last entries became.
 * It renders nothing unless the inbox flag is on and the parent is signed in.
 */
export function AssistantSection({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  const inbox = useAssistantInboxState();
  if (!assistantInboxEnabled() || !inbox || !cloud.accountId) return null;
  return <Assistant cloud={cloud} locale={locale} inbox={inbox} />;
}

function Assistant({
  cloud,
  locale,
  inbox,
}: {
  cloud: CloudCopy;
  locale: Locale;
  inbox: NonNullable<ReturnType<typeof useAssistantInboxState>>;
}) {
  const { record } = inbox;
  // The key lives in the inbox state, not here: leaving Conta must not lose the only copy.
  const shownKey = inbox.revealedKey;
  // A key made a moment ago counts as a key before the session says so (the inbox state keeps
  // that across Conta), so making another asks first instead of revoking the one just copied.
  const hasKey = cloud.assistantKey !== null || inbox.keyMade;
  // Which key the parent copied: a new key shows "Copiar" again.
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copied = shownKey !== null && copiedKey === shownKey;
  // The key calls live in the inbox state, so leaving Conta while one is out cannot start another.
  const busy = inbox.keyCall.kind === "loading";

  function create() {
    if (busy) return;
    if (hasKey && !window.confirm(t(locale, "assistant.replaceConfirm"))) return;
    void inbox.makeKey();
  }

  function revoke() {
    if (busy || !window.confirm(t(locale, "assistant.revokeConfirm"))) return;
    void inbox.dropKey();
  }

  async function copyKey() {
    if (!shownKey) return;
    try {
      await navigator.clipboard.writeText(shownKey);
      setCopiedKey(shownKey);
    } catch {
      // The key is on screen and selectable; copying by hand still works.
    }
  }

  const waitingNotLinked = inbox.mode === "peek" ? (record?.waiting ?? 0) : 0;
  const now = new Date();
  const created = cloud.assistantKey ? new Date(cloud.assistantKey.createdAt) : now;

  return (
    <div className="naptap-cloud-form naptap-assistant" data-testid="naptap-assistant">
      <h3>{t(locale, "assistant.title")}</h3>
      <p className="naptap-muted">{t(locale, "assistant.hint")}</p>

      {shownKey ? (
        <div className="naptap-assistant-key">
          <p>{t(locale, "assistant.keyShown")}</p>
          <code aria-label={t(locale, "assistant.keyLabel")} data-testid="assistant-key">
            {shownKey}
          </code>
          <button type="button" className="naptap-button naptap-button-primary" onClick={() => void copyKey()}>
            {t(locale, copied ? "assistant.keyCopied" : "assistant.copyKey")}
          </button>
          <button type="button" className="naptap-button" onClick={inbox.hideKey}>
            {t(locale, "assistant.keySaved")}
          </button>
        </div>
      ) : hasKey ? (
        <>
          <p>
            {fill(t(locale, "assistant.hasKey"), {
              when: `${formatDayStamp(created, locale)} ${formatClock(created)}`,
            })}
          </p>
          <div className="naptap-assistant-actions">
            <button type="button" className="naptap-button" disabled={busy} onClick={create}>
              {t(locale, "assistant.replace")}
            </button>
            <button type="button" className="naptap-button" disabled={busy} onClick={revoke}>
              {t(locale, "assistant.revoke")}
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="naptap-button naptap-button-primary" disabled={busy} onClick={create}>
          {t(locale, "assistant.create")}
        </button>
      )}
      <KeyCallNotice call={inbox.keyCall} locale={locale} />

      {waitingNotLinked > 0 ? (
        <p role="status" data-testid="assistant-waiting">
          {fill(t(locale, waitingNotLinked === 1 ? "assistant.waiting.one" : "assistant.waiting.other"), {
            n: String(waitingNotLinked),
          })}
        </p>
      ) : null}

      {inbox.mode === "apply"
        ? (record?.held ?? []).map((batch) => (
            <div key={batch.batchId} className="naptap-assistant-batch" data-testid="assistant-batch">
              <p>{fill(t(locale, "assistant.batch"), { n: String(batch.count) })}</p>
              <div className="naptap-assistant-actions">
                <button
                  type="button"
                  className="naptap-button naptap-button-primary"
                  onClick={() => void inbox.addBatch(batch.batchId)}
                >
                  {t(locale, "assistant.batchAdd")}
                </button>
                <button type="button" className="naptap-button" onClick={() => void inbox.discardHeld(batch.batchId)}>
                  {t(locale, "assistant.batchDiscard")}
                </button>
              </div>
            </div>
          ))
        : null}

      {record && record.outcomes.length > 0 ? (
        <section aria-labelledby="naptap-assistant-recent">
          <h4 id="naptap-assistant-recent">{t(locale, "assistant.recent")}</h4>
          <ul className="naptap-assistant-recent" data-testid="assistant-recent">
            {record.outcomes.map((outcome) => (
              <li key={outcome.id}>
                <span>{describeOutcome(outcome, locale, now)}</span>
                {outcome.heard ? <q className="naptap-muted">{outcome.heard}</q> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function KeyCallNotice({ call, locale }: { call: Remote<KeyCall>; locale: Locale }) {
  switch (call.kind) {
    case "idle":
    case "loading":
    case "ok":
      return null;
    case "error":
      return (
        <>
          <p className="naptap-muted" role="alert">
            {t(locale, "assistant.failed")}
          </p>
          <button type="button" className="naptap-button" onClick={call.retry}>
            {t(locale, "cloud.retry")}
          </button>
        </>
      );
  }
}
