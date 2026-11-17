import { failed, idle, loading, ok, type Remote } from "@/naptap/domain/remote.ts";
import type { LinkPlan } from "./link.ts";

/** The Conta screens the cloud copy shows once it knows who is signed in and what to ask. */
export type CloudScreen = "signed-out" | "ask-copy" | "offer-restore" | "choose" | "linked";

/**
 * Idle with the feature off, loading while the session or the first look at the cloud copy is
 * out, and failed, with a retry, when either could not be read.
 */
export type CloudPhase = Remote<CloudScreen>;

export type PhaseInput = {
  enabled: boolean;
  /** "loading" while the session is being read, "unreachable" when it could not be. */
  session: "loading" | "unreachable" | { signedIn: boolean };
  plan: LinkPlan | null;
  /** This tab's log has something in it. */
  phoneHasLog: boolean;
  linked: boolean;
  planFailed: boolean;
  /** Reads the session again, and asks the cloud copy again what to do. */
  retry(): void;
};

/** Which Conta screen the cloud copy shows. */
export function phaseOf({ enabled, session, plan, phoneHasLog, linked, planFailed, retry }: PhaseInput): CloudPhase {
  if (!enabled) return idle;
  if (session === "loading") return loading;
  if (session === "unreachable") return failed(retry);
  if (!session.signedIn) return ok("signed-out");
  if (plan?.kind === "choose") return ok("choose");
  // The offer is for an empty phone: once the parent logs something, it is a choice.
  if (plan?.kind === "offer-restore") return ok(phoneHasLog ? "choose" : "offer-restore");
  if (linked) return ok("linked");
  if (planFailed) return failed(retry);
  if (plan?.kind === "ask-copy") return ok("ask-copy");
  return loading;
}
