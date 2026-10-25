import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "@/daybook/daybook.css";
import "@/daybook/sky.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-sky-serif",
  subsets: ["latin"],
  weight: "variable",
});

export const metadata: Metadata = {
  title: {
    default: "Daybook",
    template: "%s",
  },
  description:
    "Track sleep, feeds, medicine, and more for one baby. Saved on this phone; signing in is optional.",
  applicationName: "NapTap",
};

export const viewport: Viewport = {
  themeColor: "#161226",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // The on-screen keyboard shrinks the page instead of covering it, so the dock of a form
  // (Voltar, Guardar) stays above the keys.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The app speaks pt-PT and English itself, so the browser must not offer to translate it:
    // a translated page has its text and the <html> attributes rewritten before React hydrates.
    <html
      lang="en"
      translate="no"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} dark h-full antialiased`}
    >
      <body className="flex min-h-dvh flex-col" suppressHydrationWarning>
        <div className="flex min-h-dvh flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
