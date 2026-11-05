import "server-only";
import { Data, Effect } from "effect";
import { assistantInboxEnabled } from "../../inbox/flag.ts";
import { cloudBackupEnabled } from "../flag.ts";
import { json } from "./http.ts";
import { getStore } from "./index.ts";
import { respond, type Answers } from "./respond.ts";
import { currentAccount } from "./session.ts";

// Signed out is an answer, not a failure: the only way this route ends without one is the flag.
class FlagOff extends Data.TaggedError("FlagOff") {}

const answers: Answers<FlagOff> = {
  FlagOff: () => new Response(null, { status: 404 }),
};

const read = Effect.gen(function* () {
  if (!cloudBackupEnabled()) return yield* Effect.fail(new FlagOff());
  const account = yield* Effect.promise(() => currentAccount());
  if (!account) return json({ signedIn: false });
  const body: Record<string, unknown> = { signedIn: true, accountId: account.id, email: account.email };
  // Conta says whether the assistant has a key, never the key (ADR 0002, section 2).
  if (assistantInboxEnabled()) {
    const createdAt = yield* Effect.promise(() => getStore().inboxKeyCreatedAt(account.id));
    body.assistantKey = createdAt === null ? null : { createdAt: new Date(createdAt).toISOString() };
  }
  return json(body);
});

/** GET /api/session: whether this browser is signed in, and to which account. */
export function sessionRequest(): Promise<Response> {
  return respond(read, answers);
}
