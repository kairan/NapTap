import type { Metadata } from "next";
import "@/daybook/daybook.css";

export const metadata: Metadata = {
  title: "Daybook",
  description:
    "Track sleep, feeds, medicine, and more for one baby. Saved on this phone, with no account.",
  applicationName: "Daybook",
};

export default function HomeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
