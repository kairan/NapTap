import type { CloudCopy } from "@/backup/use-cloud-copy.ts";
import type { AssistantInbox } from "@/inbox/use-assistant-inbox.ts";
import type { DayView } from "@/naptap/day/view-switch.tsx";
import type { Remote } from "@/naptap/domain/remote.ts";
import type { Reminders } from "@/reminders/use-reminders.ts";

/** The deployment this code was built for (next.config.ts). One value for every local build. */
export const RUNNING_VERSION = process.env.NAPTAP_VERSION || "local";

// A phone coming back with no signal yet must not reload minutes later, under a parent reading.
const ANSWER_WITHIN_MS = 5_000;

/**
 * The version the server has now, or null when it cannot be read. Only the answer `/version` gives
 * counts: a sign-in page or a hotel's Wi-Fi page is a 200 too, and a reload would land on it.
 */
export async function fetchLiveVersion(): Promise<string | null> {
  try {
    const response = await fetch("/version", {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null || !("version" in body)) return null;
    return typeof body.version === "string" && body.version ? body.version : null;
  } catch {
    return null;
  }
}

/** Any other version counts, an older one too: a rollback has to reach the phone as well. */
export function isOtherVersion(running: string, live: string | null): boolean {
  return live !== null && live !== running;
}

/** What the providers over the screens hold. Each is null where its feature is off. */
export type HeldAbove = {
  assistant: Pick<AssistantInbox, "landing" | "revealedKey" | "keyCall"> | null;
  cloud: (Pick<CloudCopy, "answer" | "copyMoved"> & {
    signIn: Pick<CloudCopy["signIn"], "busy" | "emailError" | "codeError">;
  }) | null;
  reminders: Pick<Reminders, "busy" | "failed"> | null;
};

/**
 * Whether something kept over the screens lives only in memory: the assistant key shown once, a
 * call still out, or a failure the parent may not have read. It outlives the screen that started
 * it, so it counts on every tab. An address typed on Conta and left unsent does not count, or it
 * would hold back every version until the app is closed; the code step is stored and comes back.
 */
export function holdsAbove({ assistant, cloud, reminders }: HeldAbove): boolean {
  const unsettled = (call: Remote<unknown, unknown>) => call.kind === "loading" || call.kind === "error";
  return Boolean(
    (assistant && (assistant.landing || assistant.revealedKey !== null || unsettled(assistant.keyCall))) ||
      (cloud &&
        (unsettled(cloud.answer) ||
          cloud.copyMoved ||
          cloud.signIn.busy ||
          cloud.signIn.emailError ||
          cloud.signIn.codeError)) ||
      (reminders && (reminders.busy || reminders.failed)),
  );
}

export type OnScreen = {
  tab: "today" | "day" | "routine" | "account";
  /** Today's day key. */
  today: string;
  /** Which of Dia's two views is open. */
  dayView: DayView;
  /** The day picked on each of them, or null for today. Each keeps its own while the other is open. */
  dayPicked: Record<DayView, string | null>;
  /** The day being tried on Plano de hoje, or null. One from another day is dropped there. */
  dayTried: string | null;
  /** A logger page or the baby sheet is open. */
  formOpen: boolean;
  /** The last change is only in memory: the phone refused to save it. */
  saveError: boolean;
  /** The notice that the saved log was damaged is showing. */
  recovered: boolean;
  /** See `holdsAbove`. */
  heldAbove: boolean;
};

/**
 * Whether the app can start again with nothing lost. Rotina and Conta never can: they hold forms
 * of their own.
 */
export function nothingToLose(screen: OnScreen): boolean {
  if (screen.tab !== "today" && screen.tab !== "day") return false;
  const dayRead = screen.tab === "day" ? screen.dayPicked[screen.dayView] : null;
  const readingPastDay = dayRead !== null && dayRead !== screen.today;
  return !(
    readingPastDay ||
    screen.dayTried === screen.today ||
    screen.formOpen ||
    screen.saveError ||
    screen.recovered ||
    screen.heldAbove
  );
}
