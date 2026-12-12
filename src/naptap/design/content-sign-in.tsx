"use client";

import { SignInForm } from "@/backup/sign-in-form.tsx";
import type { SignInState } from "@/backup/use-sign-in.ts";
import { ComponentCard, State } from "./board-parts.tsx";
import { useDesign } from "./design-log.tsx";

const noop = () => {};
const asyncNoop = async () => {};

function previewState(patch: Partial<SignInState>): SignInState {
  return {
    pending: null,
    email: "",
    consent: false,
    code: "",
    busy: false,
    emailError: null,
    codeError: null,
    focusCodeSeq: 0,
    consumeFocusCode: noop,
    setEmail: noop,
    setConsent: noop,
    setCode: noop,
    submitEmail: asyncNoop,
    submitCode: asyncNoop,
    backToEmail: noop,
    ...patch,
  };
}

export function SignInCard() {
  const { locale } = useDesign();
  return (
    <ComponentCard id="sign-in">
      <State label="Email step" note="Email address, privacy note consent, and primary Entrar button">
        <div className="naptap-glass naptap-cloud naptap-design-fill">
          <SignInForm
            idPrefix="design-signin-email"
            locale={locale}
            signIn={previewState({ email: "mae@exemplo.pt", consent: true })}
          />
        </div>
      </State>
      <State label="Email step (locked)" note="Shown when requesting a code during the 5-minute pause">
        <div className="naptap-glass naptap-cloud naptap-design-fill">
          <SignInForm
            idPrefix="design-signin-email-locked"
            locale={locale}
            signIn={previewState({ email: "mae@exemplo.pt", consent: true, emailError: "locked" })}
          />
        </div>
      </State>
      <State label="Email step (code spent)" note="Shown when the session cookie failed after spending a code">
        <div className="naptap-glass naptap-cloud naptap-design-fill">
          <SignInForm
            idPrefix="design-signin-code-spent"
            locale={locale}
            signIn={previewState({ email: "mae@exemplo.pt", emailError: "code-spent" })}
          />
        </div>
      </State>
      <State label="Code step" note="6-digit numeric field with one-time-code autofill and Voltar">
        <div className="naptap-glass naptap-cloud naptap-design-fill">
          <SignInForm
            idPrefix="design-signin-code"
            locale={locale}
            signIn={previewState({ pending: "mae@exemplo.pt", code: "482 910" })}
          />
        </div>
      </State>
      <State label="Code step (busy)" note="Both Entrar and Voltar stay disabled while verifying">
        <div className="naptap-glass naptap-cloud naptap-design-fill">
          <SignInForm
            idPrefix="design-signin-busy"
            locale={locale}
            signIn={previewState({ pending: "mae@exemplo.pt", code: "482 910", busy: true })}
          />
        </div>
      </State>
      <State label="Invalid code" note="Shown when the code does not match or has expired">
        <div className="naptap-glass naptap-cloud naptap-design-fill">
          <SignInForm
            idPrefix="design-signin-invalid"
            locale={locale}
            signIn={previewState({ pending: "mae@exemplo.pt", code: "000000", codeError: "invalid" })}
          />
        </div>
      </State>
      <State label="Locked (5 wrong tries)" note="5-minute pause before another round of 5 tries">
        <div className="naptap-glass naptap-cloud naptap-design-fill">
          <SignInForm
            idPrefix="design-signin-locked"
            locale={locale}
            signIn={previewState({ pending: "mae@exemplo.pt", code: "000000", codeError: "locked" })}
          />
        </div>
      </State>
      <State label="Unavailable" note="Shown when verification cannot reach the server">
        <div className="naptap-glass naptap-cloud naptap-design-fill">
          <SignInForm
            idPrefix="design-signin-unavailable"
            locale={locale}
            signIn={previewState({ pending: "mae@exemplo.pt", code: "482910", codeError: "unavailable" })}
          />
        </div>
      </State>
    </ComponentCard>
  );
}
