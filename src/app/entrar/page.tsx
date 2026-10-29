import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cloudBackupEnabled } from "@/backup/flag";

export const metadata: Metadata = {
  title: "Entrar no NapTap",
  robots: { index: false },
};

// Where the sign-in email lands. Showing this page uses nothing up: only the button, which
// mail scanners do not press, spends the token (POST /api/auth/verify). The headers that keep
// the token out of caches and Referer are in next.config.ts.
export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (!cloudBackupEnabled()) notFound();
  const { token } = await searchParams;
  const value = typeof token === "string" && token ? token : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="text-lg font-medium">Entrar no NapTap</h1>
      {value ? (
        <form method="post" action="/api/auth/verify" className="flex flex-col items-center gap-4">
          <p className="text-sm text-muted-foreground">Toque para entrar neste telemóvel.</p>
          <input type="hidden" name="token" value={value} />
          <button
            type="submit"
            className="rounded-full bg-foreground px-8 py-3 text-sm font-medium text-background"
          >
            Entrar
          </button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Esta ligação não está completa. Peça uma nova em{" "}
          <Link href="/" className="underline underline-offset-2">
            Conta
          </Link>
          .
        </p>
      )}
    </main>
  );
}
