import type { LinkPlan } from "./link.ts";

export type CloudPhase =
  | "off"
  | "loading"
  | "unreachable"
  | "signed-out"
  | "ask-copy"
  | "offer-restore"
  | "choose"
  | "linked";

export type PhaseInput = {
  enabled: boolean;
  /** Null while the session is being read, "unreachable" when it could not be. */
  session: "loading" | "unreachable" | { signedIn: boolean };
  plan: LinkPlan | null;
  /** This tab's log has something in it. */
  phoneHasLog: boolean;
  linked: boolean;
  planFailed: boolean;
};

/** Which Conta screen the cloud copy shows. */
export function phaseOf({ enabled, session, plan, phoneHasLog, linked, planFailed }: PhaseInput): CloudPhase {
  if (!enabled) return "off";
  if (session === "loading") return "loading";
  if (session === "unreachable") return "unreachable";
  if (!session.signedIn) return "signed-out";
  if (plan?.kind === "choose") return "choose";
  // The offer is for an empty phone: once the parent logs something, it is a choice.
  if (plan?.kind === "offer-restore") return phoneHasLog ? "choose" : "offer-restore";
  if (linked) return "linked";
  if (planFailed) return "unreachable";
  if (plan?.kind === "ask-copy") return "ask-copy";
  return "loading";
}
