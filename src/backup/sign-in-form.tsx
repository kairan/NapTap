"use client";

import { useEffect, useRef, type FormEvent } from "react";
import { fill, t } from "../naptap/i18n.ts";
import type { Locale } from "@/naptap/domain/types.ts";
import { SIGN_IN_CODE_LOCKOUT_MINUTES } from "./code-format.ts";
import type { CodeError, EmailError, SignInState } from "./use-sign-in.ts";

function emailAlertMessage(error: EmailError, locale: Locale): string {
  switch (error) {
    case "consent-missing":
      return t(locale, "cloud.consentRequired");
    case "consent-stale":
      return t(locale, "cloud.consentStale");
    case "invalid":
      return t(locale, "cloud.invalidEmail");
    case "rate-limited":
      return t(locale, "cloud.tooManyRequests");
    case "locked":
      return fill(t(locale, "cloud.codeLocked"), { minutes: String(SIGN_IN_CODE_LOCKOUT_MINUTES) });
    case "code-spent":
      return t(locale, "cloud.codeSpent");
    case "unavailable":
      return t(locale, "cloud.sendFailed");
  }
}

function codeAlertMessage(error: CodeError, locale: Locale): string {
  switch (error) {
    case "invalid":
      return t(locale, "cloud.invalidCode");
    case "locked":
      return fill(t(locale, "cloud.codeLocked"), { minutes: String(SIGN_IN_CODE_LOCKOUT_MINUTES) });
    case "rate-limited":
      return t(locale, "cloud.tooManyRequests");
    case "unavailable":
      return t(locale, "cloud.codeUnavailable");
  }
}

export function SignInForm({
  signIn,
  locale,
  idPrefix = "sky-cloud",
}: {
  signIn: SignInState;
  locale: Locale;
  idPrefix?: string;
}) {
  const codeInputRef = useRef<HTMLInputElement>(null);

  const { pending, focusCodeSeq, consumeFocusCode } = signIn;

  // Move focus into the code field once when the form advances from the email step so keyboard,
  // screen-reader, and iOS AutoFill users land directly in the numeric input without re-focusing
  // on later visits to Conta.
  useEffect(() => {
    if (pending !== null && focusCodeSeq > 0) {
      codeInputRef.current?.focus();
      consumeFocusCode();
    }
  }, [pending, focusCodeSeq, consumeFocusCode]);

  function onSubmitEmail(event: FormEvent) {
    event.preventDefault();
    void signIn.submitEmail();
  }

  function onSubmitCode(event: FormEvent) {
    event.preventDefault();
    void signIn.submitCode();
  }

  if (signIn.pending !== null) {
    const codeId = `${idPrefix}-code`;
    const errorId = signIn.codeError ? `${idPrefix}-code-error` : undefined;
    return (
      <form className="naptap-cloud-form" onSubmit={onSubmitCode}>
        <p className="naptap-muted" role="status">
          {fill(t(locale, "cloud.codeSent"), { email: signIn.pending })}
        </p>
        <label className="naptap-edit-label" htmlFor={codeId}>
          {t(locale, "cloud.code")}
        </label>
        <input
          ref={codeInputRef}
          id={codeId}
          className="naptap-edit-input naptap-cloud-input naptap-cloud-code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="go"
          maxLength={12}
          aria-invalid={signIn.codeError !== null || undefined}
          aria-describedby={errorId}
          value={signIn.code}
          onChange={(event) => signIn.setCode(event.target.value)}
        />
        <button type="submit" className="naptap-button naptap-button-primary" disabled={signIn.busy}>
          {t(locale, "cloud.signIn")}
        </button>
        <button type="button" className="naptap-button" disabled={signIn.busy} onClick={signIn.backToEmail}>
          {t(locale, "cloud.codeBack")}
        </button>
        {signIn.codeError ? (
          <p id={errorId} className="naptap-muted" role="alert">
            {codeAlertMessage(signIn.codeError, locale)}
          </p>
        ) : null}
      </form>
    );
  }

  const emailId = `${idPrefix}-email`;
  const consentMissing = signIn.emailError === "consent-missing";
  const consentMissingId = `${idPrefix}-consent-missing`;
  const emailErrorId = signIn.emailError && !consentMissing ? `${idPrefix}-email-error` : undefined;

  return (
    <form className="naptap-cloud-form" onSubmit={onSubmitEmail}>
      <p className="naptap-muted">{t(locale, "cloud.hint")}</p>
      <label className="naptap-edit-label" htmlFor={emailId}>
        {t(locale, "cloud.email")}
      </label>
      <input
        id={emailId}
        className="naptap-edit-input naptap-cloud-input"
        type="email"
        inputMode="email"
        autoComplete="email"
        enterKeyHint="send"
        aria-invalid={signIn.emailError === "invalid" || undefined}
        aria-describedby={emailErrorId}
        value={signIn.email}
        onChange={(event) => signIn.setEmail(event.target.value)}
      />
      <label className="naptap-cloud-consent">
        <input
          type="checkbox"
          checked={signIn.consent}
          onChange={(event) => signIn.setConsent(event.target.checked)}
          aria-describedby={consentMissing ? consentMissingId : undefined}
        />
        <span>
          {t(locale, "cloud.consent").split("{note}")[0]}
          <a href="/privacidade" target="_blank" rel="noopener">
            {t(locale, "cloud.privacyLink")}
          </a>
          {t(locale, "cloud.consent").split("{note}")[1]}
        </span>
      </label>
      <button type="submit" className="naptap-button naptap-button-primary" disabled={signIn.busy}>
        {t(locale, "cloud.signIn")}
      </button>
      {signIn.emailError ? (
        <p id={consentMissing ? consentMissingId : emailErrorId} className="naptap-muted" role="alert">
          {emailAlertMessage(signIn.emailError, locale)}
        </p>
      ) : null}
    </form>
  );
}
