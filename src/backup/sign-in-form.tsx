"use client";

import { useState, type FormEvent } from "react";
import { fill, t } from "../naptap/i18n.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { requestSignInLink } from "./actions.ts";
import { CONSENT_VERSION } from "./consent.ts";
import type { CloudCopy } from "./use-cloud-copy.ts";

export function SignInForm({ cloud, locale }: { cloud: CloudCopy; locale: Locale }) {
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
    <form className="naptap-cloud-form" onSubmit={submit}>
      <p className="naptap-muted">{t(locale, "cloud.hint")}</p>
      <label className="naptap-edit-label" htmlFor="sky-cloud-email">
        {t(locale, "cloud.email")}
      </label>
      <input
        id="sky-cloud-email"
        className="naptap-edit-input naptap-cloud-input"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <label className="naptap-cloud-consent">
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
      <button type="submit" className="naptap-button naptap-button-primary" disabled={busy}>
        {t(locale, "cloud.signIn")}
      </button>
      {consentMissing ? (
        <p id="sky-cloud-consent-missing" className="naptap-muted" role="alert">
          {t(locale, "cloud.consentRequired")}
        </p>
      ) : null}
      {consentStale ? (
        <p className="naptap-muted" role="alert">
          {t(locale, "cloud.consentStale")}
        </p>
      ) : null}
      {invalid ? (
        <p className="naptap-muted" role="alert">
          {t(locale, "cloud.invalidEmail")}
        </p>
      ) : null}
      {limited ? (
        <p className="naptap-muted" role="alert">
          {t(locale, "cloud.tooManyRequests")}
        </p>
      ) : null}
      {sendFailed ? (
        <p className="naptap-muted" role="alert">
          {t(locale, "cloud.sendFailed")}
        </p>
      ) : null}
      {sent ? (
        <p className="naptap-muted" role="status">
          {fill(t(locale, "cloud.linkSent"), { email: sent })}
        </p>
      ) : null}
    </form>
  );
}
