"use client";

import { useContext, useState, type ReactNode } from "react";
import { ConfirmSheet } from "@/naptap/ui/confirm-sheet.tsx";
import { fill, t } from "../naptap/i18n.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { formatClock, formatDayStamp } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { signOutAction } from "./actions.ts";
import { AssistantSection } from "../inbox/assistant-section.tsx";
import { CloudCopyContext } from "./cloud-copy-context.ts";
import { cloudBackupEnabled } from "./flag.ts";
import type { Remote } from "@/naptap/domain/remote.ts";
import type { CloudScreen } from "./phase.ts";
import type { Answer } from "./use-cloud-answers.ts";
import { SignInForm } from "./sign-in-form.tsx";
import type { SnapshotSummary } from "./snapshot.ts";
import { useCloudCopy, type CloudCopy } from "./use-cloud-copy.ts";

/**
 * Runs the cloud copy for the whole app, not only while Conta is open: the uploads
 * follow the log wherever the parent is. Wrap the app once, inside LogProvider.
 */
export function CloudCopyProvider({ children }: { children: ReactNode }) {
  const cloud = useCloudCopy();
  return <CloudCopyContext.Provider value={cloud}>{children}</CloudCopyContext.Provider>;
}

/**
 * The cloud copy group on Conta (/sky): sign in, the quiet status, and sign out. It
 * renders nothing unless the feature flag is on, so a parent who never signs in sees no
 * change. Waiting changes are a status line here, never a toast.
 */
export function CloudCopySection() {
  const cloud = useContext(CloudCopyContext);
  if (!cloudBackupEnabled() || !cloud) return null;
  return <CloudCopyGroup cloud={cloud} />;
}

function CloudCopyGroup({ cloud }: { cloud: CloudCopy }) {
  const { store } = useLog();
  const locale = store.locale;

  return (
    <section className="naptap-account-group" aria-labelledby="sky-acc-cloud" data-testid="naptap-cloud">
      <h2 id="sky-acc-cloud">{t(locale, "cloud.title")}</h2>
      <div className="naptap-glass naptap-cloud">
        <CloudBody cloud={cloud} locale={locale} />
        <AssistantSection cloud={cloud} locale={locale} />
      </div>
    </section>
  );
}

function CloudBody({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  const { phase } = cloud;
  switch (phase.kind) {
    case "idle":
    case "loading":
      return <p className="naptap-muted">{t(locale, "cloud.hint")}</p>;
    case "error":
      return (
        <>
          <p className="naptap-muted">{t(locale, "cloud.unreachable")}</p>
          <button type="button" className="naptap-button" onClick={phase.retry}>
            {t(locale, "cloud.retry")}
          </button>
          {/* Signed in, but the cloud copy could not be read: the parent can still leave. */}
          {cloud.accountId ? <Account cloud={cloud} locale={locale} /> : null}
        </>
      );
    case "ok":
      return <CloudScreenBody screen={phase.value} cloud={cloud} locale={locale} />;
  }
}

function CloudScreenBody({ screen, cloud, locale }: { screen: CloudScreen; cloud: CloudCopy; locale: Locale }) {
  switch (screen) {
    case "signed-out":
      return <SignInForm signIn={cloud.signIn} locale={locale} />;
    case "ask-copy":
      return (
        <>
          <AskCopy cloud={cloud} locale={locale} />
          <Account cloud={cloud} locale={locale} />
        </>
      );
    case "offer-restore":
      return (
        <>
          <OfferRestore cloud={cloud} locale={locale} />
          <Account cloud={cloud} locale={locale} />
        </>
      );
    case "choose":
      return (
        <>
          <Choose cloud={cloud} locale={locale} />
          <Account cloud={cloud} locale={locale} />
        </>
      );
    case "linked":
      return (
        <>
          <Account cloud={cloud} locale={locale} />
          {cloud.autoRestored ? <p className="naptap-muted">{t(locale, "cloud.restored")}</p> : null}
          <p className="naptap-muted" role="status">
            {statusLine(cloud, locale)}
          </p>
        </>
      );
  }
}

function statusLine(cloud: CloudCopy, locale: Locale): string {
  if (cloud.failed) return t(locale, "cloud.failed");
  if (cloud.waiting) return t(locale, "cloud.waiting");
  if (!cloud.uploadedAt) return t(locale, "cloud.nothingYet");
  return fill(t(locale, "cloud.copiedAt"), { time: formatClock(new Date(cloud.uploadedAt)) });
}

function AskCopy({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  function startEmpty() {
    if (window.confirm(t(locale, "cloud.startEmptyConfirm"))) cloud.startEmpty();
  }
  return (
    <div className="naptap-cloud-form">
      <p>{fill(t(locale, "cloud.askCopy"), { email: cloud.email ?? "" })}</p>
      <button type="button" className="naptap-button naptap-button-primary" onClick={cloud.copy}>
        {t(locale, "cloud.copy")}
      </button>
      <button type="button" className="naptap-button" onClick={startEmpty}>
        {t(locale, "cloud.startEmpty")}
      </button>
    </div>
  );
}

function Account({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  async function signOut() {
    if (signingOut) return;
    // The notice belongs to the attempt before this one, even if this one stops at the confirm.
    setSignOutFailed(false);
    if (cloud.waiting && !window.confirm(t(locale, "cloud.signOutWaiting"))) return;
    setSigningOut(true);
    try {
      await signOutAction();
      cloud.refresh();
    } catch {
      // Offline, a server error, or a stale action id after a deploy.
      setSignOutFailed(true);
    } finally {
      setSigningOut(false);
    }
  }
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  function deleteAccount() {
    setConfirmingDelete(false);
    answerTap(cloud, "delete", cloud.deleteAccount)();
  }
  return (
    <>
      <div className="naptap-cloud-account">
        <span>{fill(t(locale, "cloud.signedInAs"), { email: cloud.email ?? "" })}</span>
        <button type="button" className="naptap-button" disabled={signingOut} onClick={signOut}>
          {t(locale, "cloud.signOut")}
        </button>
      </div>
      {signOutFailed ? (
        <p className="naptap-muted" role="alert">
          {t(locale, "cloud.signOutFailed")}
        </p>
      ) : null}
      <button
        type="button"
        className="naptap-cloud-delete"
        disabled={answering(cloud)}
        onClick={() => setConfirmingDelete(true)}
      >
        {t(locale, "cloud.deleteAccount")}
      </button>
      {confirmingDelete ? (
        <ConfirmSheet
          name="delete-account"
          title={t(locale, "cloud.deleteConfirm")}
          cancel={t(locale, "cloud.deleteCancel")}
          confirm={t(locale, "cloud.deleteAccount")}
          busy={answering(cloud)}
          // The sheet closes as the deletion starts; its failure shows under the button.
          problem={null}
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={deleteAccount}
        />
      ) : null}
      <AnswerFailure answer={cloud.answer} shows={["delete"]} locale={locale} />
    </>
  );
}

function describeEntries(summary: SnapshotSummary | null, locale: Locale): string {
  if (!summary || summary.entryCount === 0) return t(locale, "cloud.noEntries");
  const count = fill(t(locale, summary.entryCount === 1 ? "cloud.entries.one" : "cloud.entries.other"), {
    n: String(summary.entryCount),
  });
  if (!summary.latestEntryAt) return count;
  const at = new Date(summary.latestEntryAt);
  return fill(t(locale, "cloud.sideSummary"), {
    count,
    when: `${formatDayStamp(at, locale)} ${formatClock(at)}`,
  });
}

// The routine is part of what a side holds (ADR 0010), so a side with changed figures says so:
// otherwise a phone with only figures reads "No entries" and choosing the copy loses them unseen.
function describeSide(summary: SnapshotSummary | null, locale: Locale): string {
  const entries = describeEntries(summary, locale);
  const ages = summary?.adjustedAges ?? 0;
  if (ages === 0) return entries;
  const routine = fill(t(locale, ages === 1 ? "cloud.routine.one" : "cloud.routine.other"), {
    n: String(ages),
  });
  return `${entries} · ${routine}`;
}

function OfferRestore({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  return (
    <div className="naptap-cloud-form">
      <p>
        {fill(t(locale, "cloud.offerRestore"), { summary: describeSide(cloud.server, locale) })}
      </p>
      <button
        type="button"
        className="naptap-button naptap-button-primary"
        disabled={answering(cloud)}
        onClick={answerTap(cloud, "restore", cloud.restore)}
      >
        {t(locale, "cloud.restore")}
      </button>
      <AnswerFailure answer={cloud.answer} shows={["restore", "keep"]} locale={locale} />
    </div>
  );
}

function Choose({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  function keepPhone() {
    if (window.confirm(t(locale, "cloud.keepPhoneConfirm"))) answerTap(cloud, "keep", cloud.keepPhone)();
  }
  function restore() {
    if (window.confirm(t(locale, "cloud.restoreConfirm"))) answerTap(cloud, "restore", cloud.restore)();
  }
  return (
    <div className="naptap-cloud-form">
      <p>{t(locale, "cloud.choose")}</p>
      <dl className="naptap-cloud-sides">
        <div>
          <dt>{t(locale, "cloud.thisPhone")}</dt>
          <dd>{describeSide(cloud.phone, locale)}</dd>
        </div>
        <div>
          <dt>{t(locale, "cloud.theCopy")}</dt>
          <dd>{describeSide(cloud.server, locale)}</dd>
        </div>
      </dl>
      {cloud.copyMoved ? (
        <p className="naptap-muted" role="status">
          {t(locale, "cloud.copyMoved")}
        </p>
      ) : null}
      <button type="button" className="naptap-button naptap-button-primary" disabled={answering(cloud)} onClick={keepPhone}>
        {t(locale, "cloud.keepPhone")}
      </button>
      <button type="button" className="naptap-button" disabled={answering(cloud)} onClick={restore}>
        {t(locale, "cloud.restoreCopy")}
      </button>
      <AnswerFailure answer={cloud.answer} shows={["restore", "keep"]} locale={locale} />
    </div>
  );
}

const answering = (cloud: CloudCopy) => cloud.answer.kind === "loading";

/**
 * What a tap on an answer's button runs. The button that asked is the retry: after its own
 * failure it runs the failure's `retry`, so there is no second button doing the same thing.
 */
function answerTap(cloud: CloudCopy, which: Answer, action: () => Promise<void>): () => void {
  const { answer } = cloud;
  return answer.kind === "error" && answer.error === which ? answer.retry : () => void action();
}

/** The failure of the answers this place shows; nothing changed, and its button tries again. */
function AnswerFailure({
  answer,
  shows,
  locale,
}: {
  answer: Remote<Answer, Answer>;
  shows: readonly Answer[];
  locale: Locale;
}) {
  switch (answer.kind) {
    case "idle":
    case "loading":
    case "ok":
      return null;
    case "error":
      if (!shows.includes(answer.error)) return null;
      return (
        <p className="naptap-muted" role="alert">
          {t(locale, answer.error === "delete" ? "cloud.deleteFailed" : "cloud.restoreFailed")}
        </p>
      );
  }
}
