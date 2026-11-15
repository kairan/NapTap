import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignBoard } from "@/naptap/design/design-board";
import { designPageEnabled } from "@/naptap/design/flag";
// The board's own stylesheet, for this page only: the app's sheets come from layout.tsx.
import "@/naptap/design/design.css";

export const metadata: Metadata = {
  title: "NapTap design",
  robots: { index: false },
};

// Every reusable piece of the app in all its states, for whoever builds the next screen. A
// developer's page: a 404 in a production build unless NEXT_PUBLIC_DESIGN_PAGE=1.
export default function DesignPage() {
  if (!designPageEnabled()) notFound();
  return <DesignBoard />;
}
