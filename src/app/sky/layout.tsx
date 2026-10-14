import type { Metadata } from "next";
import { Fraunces } from "next/font/google";
import "@/daybook/daybook.css";
import "@/daybook/sky.css";

const fraunces = Fraunces({
  variable: "--font-sky-serif",
  subsets: ["latin"],
  weight: "variable",
});

export const metadata: Metadata = {
  title: "Daybook",
};

export default function SkyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`${fraunces.variable} flex min-h-dvh flex-1 flex-col`}>
      {children}
    </div>
  );
}
