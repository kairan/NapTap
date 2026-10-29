"use client";

import { useEffect, useState } from "react";

// A plain form POST, so it works before this hydrates. It locks on submit: a second tap while
// the first response is outstanding would drop that response's Set-Cookie, and the second request
// would find the token already spent.
export function ConfirmForm({ token }: { token: string }) {
  const [sending, setSending] = useState(false);

  // Back from the app can restore this page, locked, from the back/forward cache.
  useEffect(() => {
    const unlock = (event: PageTransitionEvent) => {
      if (event.persisted) setSending(false);
    };
    window.addEventListener("pageshow", unlock);
    return () => window.removeEventListener("pageshow", unlock);
  }, []);

  return (
    <form
      method="post"
      action="/api/auth/verify"
      onSubmit={() => setSending(true)}
      className="flex flex-col items-center gap-4"
    >
      <p className="text-sm text-muted-foreground">Toque para entrar neste telemóvel.</p>
      <input type="hidden" name="token" value={token} />
      <button
        type="submit"
        disabled={sending}
        className="rounded-full bg-foreground px-8 py-3 text-sm font-medium text-background disabled:opacity-60"
      >
        Entrar
      </button>
    </form>
  );
}
