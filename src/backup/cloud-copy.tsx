"use client";

import { useContext, useState, type FormEvent, type ReactNode } from "react";
import { ConfirmSheet } from "@/naptap/ui/confirm-sheet.tsx";
import { fill, t } from "../naptap/i18n.ts";
import { useLog } from "@/naptap/storage/store.tsx";
import { formatClock, formatDayStamp } from "@/naptap/domain/time.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { requestSignInLink, signOutAction } from "./actions.ts";
import { AssistantSection } from "../inbox/assistant-section.tsx";
import { CloudCopyContext } from "./cloud-copy-context.ts";
import { CONSENT_VERSION } from "./consent.ts";
import { cloudBackupEnabled } from "./flag.ts";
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
    <section className="sky-acc-group" aria-labelledby="sky-acc-cloud" data-testid="sky-cloud">
      <h2 id="sky-acc-cloud">{t(locale, "cloud.title")}</h2>
      <div className="sky-glass sky-cloud">
        <CloudBody cloud={cloud} locale={locale} />
        <AssistantSection cloud={cloud} locale={locale} />
      </div>
    </section>
  );
}

function CloudBody({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  switch (cloud.phase) {
    case "off":
    case "loading":
      return <p className="sky-muted">{t(locale, "cloud.hint")}</p>;
    case "unreachable":
      return (
        <>
          <p className="sky-muted">{t(locale, "cloud.unreachable")}</p>
          <button type="button" className="sky-btn" onClick={cloud.refresh}>
            {t(locale, "cloud.retry")}
          </button>
          {/* Signed in, but the cloud copy could not be read: the parent can still leave. */}
          {cloud.accountId ? <Account cloud={cloud} locale={locale} /> : null}
        </>
      );
    case "signed-out":
      return <SignInForm cloud={cloud} locale={locale} />;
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
          {cloud.autoRestored ? <p className="sky-muted">{t(locale, "cloud.restored")}</p> : null}
          <p className="sky-muted" role="status">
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

function SignInForm({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [limited, setLimited] = useState(false);
  const [consent, setConsent] = useState(false);
  const [consentMissing, setConsentMissing] = useState(false);
  const [consentStale, setConsentStale] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !email.trim()) return;
    // Every notice belongs to the attempt before this one: none of them may sit under this
    // attempt's answer, including the one that returns early below.
    setSent(null);
    setInvalid(false);
    setLimited(false);
    setSendFailed(false);
    setConsentStale(false);
    // Nothing is sent, and nothing is stored, until the parent has agreed to the privacy note.
    setConsentMissing(!consent);
    if (!consent) return;
    setBusy(true);
    // A rejection (offline, a server error, a stale action id) must not leave the button off.
    const result = await requestSignInLink(email.trim(), CONSENT_VERSION)
      .catch(() => null)
      .finally(() => setBusy(false));
    setConsentStale(result !== null && !result.ok && result.error === "consent-required");
    setLimited(result !== null && !result.ok && result.error === "rate-limited");
    setSendFailed(
      result === null ||
        (!result.ok &&
          result.error !== "invalid-email" &&
          result.error !== "rate-limited" &&
          result.error !== "consent-required"),
    );
    setInvalid(result !== null && !result.ok && result.error === "invalid-email");
    // A refusal must not sit under the notice of an earlier request that did go out.
    setSent(result?.ok ? email.trim() : null);
    if (result?.ok) cloud.refresh();
  }

  return (
    <form className="sky-cloud-form" onSubmit={submit}>
      <p className="sky-muted">{t(locale, "cloud.hint")}</p>
      <label className="sky-ed-label" htmlFor="sky-cloud-email">
        {t(locale, "cloud.email")}
      </label>
      <input
        id="sky-cloud-email"
        className="sky-ed-input sky-cloud-input"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <label className="sky-cloud-consent">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => {
            setConsent(event.target.checked);
            setConsentMissing(false);
          }}
          aria-describedby={consentMissing ? "sky-cloud-consent-missing" : undefined}
        />
        <span>
          {t(locale, "cloud.consent").split("{note}")[0]}
          <a href="/privacidade" target="_blank" rel="noopener">
            {t(locale, "cloud.privacyLink")}
          </a>
          {t(locale, "cloud.consent").split("{note}")[1]}
        </span>
      </label>
      <button type="submit" className="sky-btn sky-btn-pri" disabled={busy}>
        {t(locale, "cloud.signIn")}
      </button>
      {consentMissing ? (
        <p id="sky-cloud-consent-missing" className="sky-muted" role="alert">
          {t(locale, "cloud.consentRequired")}
        </p>
      ) : null}
      {consentStale ? (
        <p className="sky-muted" role="alert">
          {t(locale, "cloud.consentStale")}
        </p>
      ) : null}
      {invalid ? (
        <p className="sky-muted" role="alert">
          {t(locale, "cloud.invalidEmail")}
        </p>
      ) : null}
      {limited ? (
        <p className="sky-muted" role="alert">
          {t(locale, "cloud.tooManyRequests")}
        </p>
      ) : null}
      {sendFailed ? (
        <p className="sky-muted" role="alert">
          {t(locale, "cloud.sendFailed")}
        </p>
      ) : null}
      {sent ? (
        <p className="sky-muted" role="status">
          {fill(t(locale, "cloud.linkSent"), { email: sent })}
        </p>
      ) : null}
    </form>
  );
}

function AskCopy({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  function startEmpty() {
    if (window.confirm(t(locale, "cloud.startEmptyConfirm"))) cloud.startEmpty();
  }
  return (
    <div className="sky-cloud-form">
      <p>{fill(t(locale, "cloud.askCopy"), { email: cloud.email ?? "" })}</p>
      <button type="button" className="sky-btn sky-btn-pri" onClick={cloud.copy}>
        {t(locale, "cloud.copy")}
      </button>
      <button type="button" className="sky-btn" onClick={startEmpty}>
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
    void cloud.deleteAccount();
  }
  return (
    <>
      <div className="sky-cloud-account">
        <span>{fill(t(locale, "cloud.signedInAs"), { email: cloud.email ?? "" })}</span>
        <button type="button" className="sky-btn" disabled={signingOut} onClick={signOut}>
          {t(locale, "cloud.signOut")}
        </button>
      </div>
      {signOutFailed ? (
        <p className="sky-muted" role="alert">
          {t(locale, "cloud.signOutFailed")}
        </p>
      ) : null}
      <button
        type="button"
        className="sky-cloud-delete"
        disabled={cloud.working}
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
          busy={cloud.working}
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={deleteAccount}
        />
      ) : null}
      {cloud.deleteFailed ? (
        <p className="sky-muted" role="alert">
          {t(locale, "cloud.deleteFailed")}
        </p>
      ) : null}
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
    <div className="sky-cloud-form">
      <p>
        {fill(t(locale, "cloud.offerRestore"), { summary: describeSide(cloud.server, locale) })}
      </p>
      <button
        type="button"
        className="sky-btn sky-btn-pri"
        disabled={cloud.working}
        onClick={() => void cloud.restore()}
      >
        {t(locale, "cloud.restore")}
      </button>
      {cloud.restoreFailed ? <Failure locale={locale} /> : null}
    </div>
  );
}

function Choose({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
  function keepPhone() {
    if (window.confirm(t(locale, "cloud.keepPhoneConfirm"))) void cloud.keepPhone();
  }
  function restore() {
    if (window.confirm(t(locale, "cloud.restoreConfirm"))) void cloud.restore();
  }
  return (
    <div className="sky-cloud-form">
      <p>{t(locale, "cloud.choose")}</p>
      <dl className="sky-cloud-sides">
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
        <p className="sky-muted" role="status">
          {t(locale, "cloud.copyMoved")}
        </p>
      ) : null}
      <button type="button" className="sky-btn sky-btn-pri" disabled={cloud.working} onClick={keepPhone}>
        {t(locale, "cloud.keepPhone")}
      </button>
      <button type="button" className="sky-btn" disabled={cloud.working} onClick={restore}>
        {t(locale, "cloud.restoreCopy")}
      </button>
      {cloud.restoreFailed ? <Failure locale={locale} /> : null}
    </div>
  );
}

function Failure({ locale }: { locale: Locale }) {
  return (
    <p className="sky-muted" role="alert">
      {t(locale, "cloud.restoreFailed")}
    </p>
  );
}
