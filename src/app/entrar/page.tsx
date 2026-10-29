import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cloudBackupEnabled } from "@/backup/flag";
import { t } from "@/daybook/i18n";

export const metadata: Metadata = {
  title: "Entrar no NapTap",
  robots: { index: false },
};

// Runs as soon as the HTML is parsed, not after hydration (which can take seconds on a slow
// phone): a second tap while the first POST is outstanding would drop that response's Set-Cookie,
// and the second request would find the token already spent. It also leaves a restored
// back/forward-cache copy of this page, whose token is spent by then, for the app.
const LOCK_SCRIPT = `(function(){var f=document.getElementById("entrar-form");if(!f)return;var b=f.querySelector("button");f.addEventListener("submit",function(){b.disabled=true});addEventListener("pageshow",function(e){if(e.persisted)location.replace("/")})})();`;

// Where the sign-in email lands. Showing this page uses nothing up: only the button, which
// mail scanners do not press, spends the token (POST /api/auth/verify). A link that did not work
// comes back here with ?failed=1, to say so, and a database error with the token and ?error=1, to
// try again. The headers that keep the token out of caches and Referer are in next.config.ts.
export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (!cloudBackupEnabled()) notFound();
  const { token, failed, error } = await searchParams;
  const value = typeof token === "string" && token ? token : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="text-lg font-medium">Entrar no NapTap</h1>
      {value ? (
        <form id="entrar-form" method="post" action="/api/auth/verify" className="flex flex-col items-center gap-4">
          <p className="text-sm text-muted-foreground" role={error ? "alert" : undefined}>
            {error ? "Não foi possível entrar agora. Tente outra vez." : "Toque para entrar neste telemóvel."}
          </p>
          <input type="hidden" name="token" value={value} />
          <button
            type="submit"
            className="rounded-full bg-foreground px-8 py-3 text-sm font-medium text-background disabled:opacity-60"
          >
            Entrar
          </button>
          <script dangerouslySetInnerHTML={{ __html: LOCK_SCRIPT }} />
        </form>
      ) : (
        <>
          <p className="text-sm text-muted-foreground" role="alert">
            {failed ? t("pt", "cloud.signInFailed") : "Esta ligação não está completa. Peça outra."}
          </p>
          <Link href="/" className="text-sm underline underline-offset-2">
            Voltar ao NapTap
          </Link>
        </>
      )}
    </main>
  );
}
