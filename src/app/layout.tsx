import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { THEME_COLOR } from "./theme-color";
// In cascade order; src/naptap/stylesheets.ts lists the same files.
import "@/naptap/tokens.css";
import "@/naptap/shell.css";
import "@/naptap/ui/ui.css";
import "@/naptap/ui/sleep-kind.css";
import "@/naptap/ui/add-sheet.css";
import "@/naptap/ui/picker-sheet.css";
import "@/naptap/today/day-plan.css";
import "@/naptap/today/today.css";
import "@/naptap/day/day.css";
import "@/naptap/logger/logger.css";
import "@/naptap/event-type/event-type.css";
import "@/naptap/routine/routine.css";
import "@/naptap/account/account.css";
import "@/naptap/reminders/reminders.css";
import "@/naptap/contrast.css";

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
    default: "NapTap",
    template: "%s",
  },
  description:
    "Track sleep, feeds, medicine, and more for one baby. Saved on this phone; signing in is optional.",
  applicationName: "NapTap",
  // Opened from the iPhone home screen, the app fills the screen without Safari's bars. The
  // status bar keeps its own strip ("default"): the page pads only the bottom safe area.
  appleWebApp: { capable: true, title: "NapTap", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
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
