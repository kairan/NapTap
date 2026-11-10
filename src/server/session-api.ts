import "server-only";
import { Effect, type Layer } from "effect";
import { assistantInboxEnabled } from "../inbox/flag.ts";
import { cloudBackupEnabled } from "../backup/flag.ts";
import { json } from "./http.ts";
import { respond } from "./respond.ts";
import { Store, signedInAccount, type Session } from "./services.ts";

// Signed out is an answer, not a failure, and the flag is answered at the edge: this route has no
// failure of its own.
const read = Effect.gen(function* () {
  const account = yield* signedInAccount;
  if (!account) return json({ signedIn: false });
  const body: Record<string, unknown> = { signedIn: true, accountId: account.id, email: account.email };
  // Conta says whether the assistant has a key, never the key (ADR 0002, section 2).
  if (assistantInboxEnabled()) {
    const store = yield* Store;
    const createdAt = yield* Effect.promise(() => store.inboxKeyCreatedAt(account.id));
    body.assistantKey = createdAt === null ? null : { createdAt: new Date(createdAt).toISOString() };
  }
  return json(body);
});

/** GET /api/session over the given services: whether this browser is signed in, and to which account. */
export function sessionRoute(services: Layer.Layer<Store | Session>) {
  return () => respond({ enabled: cloudBackupEnabled, services }, read, {});
}
