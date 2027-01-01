/** The deployment this code was built for (next.config.ts). One value for every local build. */
export const RUNNING_VERSION = process.env.NAPTAP_VERSION || "local";

// A phone coming back with no signal yet must not reload minutes later, under a parent reading.
const ANSWER_WITHIN_MS = 5_000;

/** The version the server has now, or null when it cannot be read. */
export async function fetchLiveVersion(): Promise<string | null> {
  try {
    const response = await fetch("/version", {
      cache: "no-store",
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });
    if (!response.ok) return null;
    return (await response.text()).trim() || null;
  } catch {
    return null;
  }
}

/** Any other version counts, an older one too: a rollback has to reach the phone as well. */
export function isOtherVersion(running: string, live: string | null): boolean {
  return live !== null && live !== running;
}

export type OnScreen = {
  tab: "today" | "day" | "routine" | "account";
  /** A day other than today is being read on Dia. */
  pastDay: boolean;
  /** A logger page or the baby sheet is open. */
  formOpen: boolean;
  /** A day is being tried on Plano de hoje. */
  simulating: boolean;
  /** The last change is only in memory: the phone refused to save it. */
  saveError: boolean;
  /** The notice that the saved log was damaged is showing. */
  recovered: boolean;
  /** The assistant's "added" notice, with its Desfazer, is showing. */
  assistantNotice: boolean;
};

/**
 * Whether the app can start again with nothing lost. Rotina and Conta never can: they hold forms,
 * a sign-in under way and a key that is shown once.
 */
export function nothingToLose(screen: OnScreen): boolean {
  if (screen.tab !== "today" && screen.tab !== "day") return false;
  return !(
    screen.pastDay ||
    screen.formOpen ||
    screen.simulating ||
    screen.saveError ||
    screen.recovered ||
    screen.assistantNotice
  );
}
