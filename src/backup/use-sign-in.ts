"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { requestSignInCode, verifySignInCode } from "./actions.ts";
import { fetchSession, type Session } from "./client.ts";
import { normalizeSignInCode } from "./code-format.ts";
import { CONSENT_VERSION } from "./consent.ts";
import {
  PENDING_SIGN_IN_KEY,
  clearPendingSignIn,
  loadPendingSignIn,
  parsePendingSignIn,
  savePendingSignIn,
} from "./pending-sign-in.ts";

export type EmailError =
  | "invalid"
  | "consent-missing"
  | "consent-stale"
  | "rate-limited"
  | "locked"
  | "code-spent"
  | "unavailable";

export type CodeError = "invalid" | "locked" | "rate-limited" | "unavailable";

export type SignInState = {
  /** The address waiting for its 6-digit code, or null on the email step. */
  pending: string | null;
  email: string;
  consent: boolean;
  code: string;
  busy: boolean;
  emailError: EmailError | null;
  codeError: CodeError | null;
  /** Bumped when moving from the email step to the code step so the form focuses the code field once. */
  focusCodeSeq: number;
  consumeFocusCode(): void;
  setEmail(value: string): void;
  setConsent(value: boolean): void;
  setCode(value: string): void;
  submitEmail(): Promise<void>;
  submitCode(): Promise<void>;
  backToEmail(): void;
};

/**
 * Owns the sign-in flow above the Conta screen (inside CloudCopyProvider) so an in-flight code
 * request or verification survives leaving Conta and returning mid-call, and a second tab signing
 * in stands down cleanly without showing a false "invalid code" alert.
 */
export function useSignIn(refresh: () => Promise<Session | null>, signedIn: boolean): SignInState {
  const [initialPending] = useState<string | null>(() => loadPendingSignIn()?.email ?? null);
  const [pending, setPending] = useState<string | null>(initialPending);
  const [email, setEmail] = useState<string>(initialPending ?? "");
  const [consent, setConsentState] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [emailError, setEmailError] = useState<EmailError | null>(null);
  const [codeError, setCodeError] = useState<CodeError | null>(null);
  const [focusCodeSeq, setFocusCodeSeq] = useState(0);
  const [wasSignedIn, setWasSignedIn] = useState(signedIn);

  // Whenever auth status flips (signing in or signing out / deleting the account), reset the whole
  // form so the consent checkbox never comes back pre-ticked and the previous email is cleared.
  if (signedIn !== wasSignedIn) {
    setWasSignedIn(signedIn);
    setPending(null);
    setEmail("");
    setConsentState(false);
    setCode("");
    setCodeError(null);
    setEmailError(null);
    setFocusCodeSeq(0);
  }

  // Mirrors `busy` and `signedIn` synchronously across awaits.
  const busyRef = useRef(false);
  const signedInRef = useRef(signedIn);

  const consumeFocusCode = useCallback(() => {
    setFocusCodeSeq(0);
  }, []);

  const setConsent = useCallback((value: boolean) => {
    setConsentState(value);
    if (value) setEmailError((current) => (current === "consent-missing" ? null : current));
  }, []);

  useEffect(() => {
    signedInRef.current = signedIn;
    if (signedIn) clearPendingSignIn();
  }, [signedIn]);

  // Sync the pending code step across tabs: when another tab finishes signing in (or taps Voltar)
  // it clears PENDING_SIGN_IN_KEY, so this tab drops its code step and refreshes its session.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== PENDING_SIGN_IN_KEY) return;
      if (event.newValue === null) {
        setPending(null);
        setCode("");
        setCodeError(null);
        void refresh();
        return;
      }
      const next = parsePendingSignIn(event.newValue, Date.now());
      if (next) {
        setPending(next.email);
        setEmail(next.email);
        setCode("");
        setCodeError(null);
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [refresh]);

  const submitEmail = useCallback(async () => {
    if (busyRef.current) return;
    // Clear the previous attempt's notice before any early return.
    setEmailError(null);
    const trimmed = email.trim();
    if (!trimmed) return;
    // Nothing is sent, and nothing is stored, until the parent has agreed to the privacy note.
    if (!consent) {
      setEmailError("consent-missing");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      // A rejection (offline, a server error, a stale action id) must not leave the button off.
      const result = await requestSignInCode(trimmed, CONSENT_VERSION).catch(() => null);
      // Another tab signed in while this request was in flight: do not leave a stale code step
      // behind in localStorage.
      if (signedInRef.current) return;
      if (result?.ok) {
        savePendingSignIn(trimmed);
        setPending(trimmed);
        setCode("");
        setCodeError(null);
        setFocusCodeSeq((n) => n + 1);
        return;
      }
      if (result !== null && !result.ok) {
        if (result.error === "consent-required") setEmailError("consent-stale");
        else if (result.error === "rate-limited") setEmailError("rate-limited");
        else if (result.error === "locked") setEmailError("locked");
        else if (result.error === "invalid-email") setEmailError("invalid");
        else setEmailError("unavailable");
        return;
      }
      setEmailError("unavailable");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [email, consent]);

  const submitCode = useCallback(async () => {
    if (busyRef.current || !pending) return;
    // Clear the previous attempt's notice before any early return.
    setCodeError(null);
    if (!code.trim()) return;
    // Client-side format check avoids a round-trip (and a counted code-failed outcome) for typos;
    // the server still enforces the same parser.
    if (!normalizeSignInCode(code)) {
      setCodeError("invalid");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await verifySignInCode(pending, code).catch(() => null);
      if (result?.ok) {
        clearPendingSignIn();
        // Keep the code step busy until the refreshed session arrives so the email step does not
        // flash in between.
        const session = await refresh().catch(() => null);
        if (!session?.signedIn) {
          setEmail(pending);
          setPending(null);
          setCode("");
          // If /api/session answered signed-out (e.g. cookies blocked), settle with a message
          // instead of silently dropping back to the email form.
          if (session !== null) setEmailError("code-spent");
        }
        return;
      }
      if (result !== null && !result.ok && result.error === "code-spent") {
        clearPendingSignIn();
        setEmail(pending);
        setPending(null);
        setCode("");
        setCodeError(null);
        setEmailError("code-spent");
        return;
      }
      if (result !== null && !result.ok && result.error === "invalid-code") {
        // Another tab may have just signed in with this same code. Probe /api/session directly so
        // a flaky connection here does not flip the screen to "unreachable" and hide the alert.
        const session = await fetchSession().catch(() => null);
        if (session?.signedIn) {
          await refresh().catch(() => null);
          return;
        }
        setCodeError("invalid");
        return;
      }
      if (result !== null && !result.ok && result.error === "locked") setCodeError("locked");
      else if (result !== null && !result.ok && result.error === "rate-limited") setCodeError("rate-limited");
      else setCodeError("unavailable");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [pending, code, refresh]);

  const backToEmail = useCallback(() => {
    if (busyRef.current) return;
    clearPendingSignIn();
    if (pending) setEmail(pending);
    setPending(null);
    setCode("");
    setCodeError(null);
    setEmailError(null);
    setFocusCodeSeq(0);
  }, [pending]);

  return {
    pending,
    email,
    consent,
    code,
    busy,
    emailError,
    codeError,
    focusCodeSeq,
    consumeFocusCode,
    setEmail,
    setConsent,
    setCode,
    submitEmail,
    submitCode,
    backToEmail,
  };
}
