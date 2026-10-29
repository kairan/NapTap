import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cloudBackupEnabled } from "@/backup/flag";
import { t } from "@/daybook/i18n";
import { ConfirmForm } from "./confirm-form";

export const metadata: Metadata = {
  title: "Entrar no NapTap",
  robots: { index: false },
};

// Where the sign-in email lands. Showing this page uses nothing up: only the button, which
// mail scanners do not press, spends the token (POST /api/auth/verify). A link that did not work
// comes back here with ?failed=1, to say so. The headers that keep the token out of caches and
// Referer are in next.config.ts.
export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (!cloudBackupEnabled()) notFound();
  const { token, failed } = await searchParams;
  const value = typeof token === "string" && token ? token : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="text-lg font-medium">Entrar no NapTap</h1>
      {value ? (
        <ConfirmForm token={value} />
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
