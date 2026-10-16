import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Daybook",
    template: "%s",
  },
  description:
    "Local-first baby care: Daybook at / and legacy NapTap at /legacy. Saved on this phone, with no account.",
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
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="flex min-h-dvh flex-col" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
