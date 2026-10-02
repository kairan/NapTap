import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <main
      className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center"
    >
      <h1 className="text-lg font-medium">Page not found</h1>
      <p className="text-sm text-muted-foreground">
        <Link href="/" className="underline underline-offset-2">Daybook</Link>
        <span aria-hidden="true"> · </span>
        <Link href="/legacy" className="underline underline-offset-2">
          Legacy NapTap
        </Link>
      </p>
    </main>
  );
}
