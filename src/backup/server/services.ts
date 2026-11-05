import "server-only";
import { Context, Effect, Layer } from "effect";
import { getStore } from "./index.ts";
import { currentAccount } from "./session.ts";
import type { Account, BackupStore } from "./store.ts";

/** The store a route program reads and writes (ADR 0004, step 2). */
export class Store extends Context.Service<Store, BackupStore>()("naptap/backup/Store") {}

/** The account of this request's session cookie, or null when there is none. */
export class Session extends Context.Service<Session, { readonly account: Effect.Effect<Account | null> }>()(
  "naptap/backup/Session",
) {}

export const signedInAccount = Effect.flatMap(Session, (session) => session.account);

// getStore() stays the one place that picks the store, so the routes, the alerts and the server
// actions share one connection pool. In production without DATABASE_URL it throws: this layer
// cannot be built, a build that throws is a defect, and the route rejects (Next answers 500).
export const StoreLive = Layer.sync(Store, getStore);

// The cookie is read when a program asks for the account, not when the layer is built.
const SessionLive = Layer.effect(
  Session,
  Effect.map(Store, (store) => ({ account: Effect.promise(() => currentAccount(store)) })),
);

/** What the routes run on in production. */
export const ServerLive = SessionLive.pipe(Layer.provideMerge(StoreLive));

/** The same services over a given store and session, for tests: each run reads them afresh. */
export function servicesOver(store: () => BackupStore, account: () => Promise<Account | null>) {
  return Layer.mergeAll(Layer.sync(Store, store), Layer.succeed(Session, { account: Effect.promise(account) }));
}
