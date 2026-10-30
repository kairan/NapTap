import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cloudBackupEnabled } from "@/backup/flag";
import { PRIVACY_NOTE } from "@/backup/privacy-note";

export const metadata: Metadata = {
  title: "Nota de privacidade do NapTap",
  robots: { index: false },
};

// The note the sign-in form asks a parent to accept, and the sign-in email links to. It describes
// the cloud copy, so it answers 404 while the cloud copy is off, like the other cloud pages.
export default function PrivacidadePage() {
  if (!cloudBackupEnabled()) notFound();

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-xl font-medium">{PRIVACY_NOTE.title}</h1>
        <p className="text-sm text-muted-foreground">Versão de {PRIVACY_NOTE.version}</p>
        <p className="text-sm leading-relaxed">{PRIVACY_NOTE.intro}</p>
      </header>
      {PRIVACY_NOTE.sections.map((section) => (
        <section key={section.heading} className="flex flex-col gap-2">
          <h2 className="text-base font-medium">{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="text-sm leading-relaxed">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      <Link href="/" className="text-sm underline underline-offset-2">
        Voltar ao NapTap
      </Link>
    </main>
  );
}
