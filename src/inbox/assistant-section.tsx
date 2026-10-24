"use client";

import { useState } from "react";
import type { CloudCopy } from "../backup/use-cloud-copy.ts";
import { t } from "../daybook/i18n.ts";
import { formatClock, formatDayStamp } from "../daybook/time.ts";
import type { Locale } from "../daybook/types.ts";
import { createAssistantKeyAction, revokeAssistantKeyAction } from "./actions.ts";
import { useAssistantInboxState } from "./assistant-inbox.tsx";
import { describeOutcome } from "./describe.ts";
import { assistantInboxEnabled } from "./flag.ts";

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
  // A key was made a moment ago and the session has not said so yet: it counts as a key, so
  // making another asks first instead of silently revoking the one just copied.
  const [madeNow, setMadeNow] = useState(false);
  const hasKey = cloud.assistantKey !== null || madeNow;
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function create() {
    if (busy) return;
    if (hasKey && !window.confirm(t(locale, "assistant.replaceConfirm"))) return;
    setBusy(true);
    setFailed(false);
    // A rejection (offline, a server error, a stale action id) fails the same way.
    const result = await createAssistantKeyAction()
      .catch(() => ({ ok: false as const }))
      .finally(() => setBusy(false));
    if (!result.ok) {
      setFailed(true);
      return;
    }
    setCopied(false);
    setMadeNow(true);
    inbox.revealKey(result.key);
    cloud.refresh();
  }

  async function revoke() {
    if (busy || !window.confirm(t(locale, "assistant.revokeConfirm"))) return;
    setBusy(true);
    setFailed(false);
    const result = await revokeAssistantKeyAction()
      .catch(() => ({ ok: false }))
      .finally(() => setBusy(false));
    if (!result.ok) {
      setFailed(true);
      return;
    }
    setMadeNow(false);
    inbox.hideKey();
    cloud.refresh();
  }

  async function copyKey() {
    if (!shownKey) return;
    try {
      await navigator.clipboard.writeText(shownKey);
      setCopied(true);
    } catch {
      // The key is on screen and selectable; copying by hand still works.
    }
  }

  const waitingNotLinked = inbox.mode === "peek" ? (record?.waiting ?? 0) : 0;
  const now = new Date();
  const created = cloud.assistantKey ? new Date(cloud.assistantKey.createdAt) : now;

  return (
    <div className="sky-cloud-form sky-assistant" data-testid="sky-assistant">
      <h3>{t(locale, "assistant.title")}</h3>
      <p className="sky-muted">{t(locale, "assistant.hint")}</p>

      {shownKey ? (
        <div className="sky-assistant-key">
          <p>{t(locale, "assistant.keyShown")}</p>
          <code aria-label={t(locale, "assistant.keyLabel")} data-testid="assistant-key">
            {shownKey}
          </code>
          <button type="button" className="sky-btn sky-btn-pri" onClick={() => void copyKey()}>
            {t(locale, copied ? "assistant.keyCopied" : "assistant.copyKey")}
          </button>
          <button type="button" className="sky-btn" onClick={inbox.hideKey}>
            {t(locale, "assistant.keySaved")}
          </button>
        </div>
      ) : hasKey ? (
        <>
          <p>
            {t(locale, "assistant.hasKey").replace(
              "{when}",
              `${formatDayStamp(created, locale)} ${formatClock(created)}`,
            )}
          </p>
          <div className="sky-assistant-actions">
            <button type="button" className="sky-btn" disabled={busy} onClick={() => void create()}>
              {t(locale, "assistant.replace")}
            </button>
            <button type="button" className="sky-btn" disabled={busy} onClick={() => void revoke()}>
              {t(locale, "assistant.revoke")}
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="sky-btn sky-btn-pri" disabled={busy} onClick={() => void create()}>
          {t(locale, "assistant.create")}
        </button>
      )}
      {failed ? (
        <p className="sky-muted" role="alert">
          {t(locale, "assistant.failed")}
        </p>
      ) : null}

      {waitingNotLinked > 0 ? (
        <p role="status" data-testid="assistant-waiting">
          {t(locale, waitingNotLinked === 1 ? "assistant.waiting.one" : "assistant.waiting.other").replace(
            "{n}",
            String(waitingNotLinked),
          )}
        </p>
      ) : null}

      {inbox.mode === "apply"
        ? (record?.held ?? []).map((batch) => (
            <div key={batch.batchId} className="sky-assistant-batch" data-testid="assistant-batch">
              <p>{t(locale, "assistant.batch").replace("{n}", String(batch.count))}</p>
              <div className="sky-assistant-actions">
                <button
                  type="button"
                  className="sky-btn sky-btn-pri"
                  onClick={() => void inbox.addBatch(batch.batchId)}
                >
                  {t(locale, "assistant.batchAdd")}
                </button>
                <button type="button" className="sky-btn" onClick={() => void inbox.discardHeld(batch.batchId)}>
                  {t(locale, "assistant.batchDiscard")}
                </button>
              </div>
            </div>
          ))
        : null}

      {record && record.outcomes.length > 0 ? (
        <section aria-labelledby="sky-assistant-recent">
          <h4 id="sky-assistant-recent">{t(locale, "assistant.recent")}</h4>
          <ul className="sky-assistant-recent" data-testid="assistant-recent">
            {record.outcomes.map((outcome) => (
              <li key={outcome.id}>
                <span>{describeOutcome(outcome, locale, now)}</span>
                {outcome.heard ? <q className="sky-muted">{outcome.heard}</q> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
