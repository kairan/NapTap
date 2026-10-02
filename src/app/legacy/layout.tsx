import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "NapTap",
  description:
    "Track sleep and feeds for one baby. Saved on this phone, with no account.",
  applicationName: "NapTap",
};

export default function LegacyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
