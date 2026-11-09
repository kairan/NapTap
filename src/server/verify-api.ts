import "server-only";
import { Data, Effect, type Layer } from "effect";
import { NextResponse, type NextRequest } from "next/server";
import type { VerifyOutcome } from "@/alerts/outcomes";
import { recordOutcome } from "@/alerts/record";
import { cloudBackupEnabled } from "../backup/flag.ts";
import { sameOrigin } from "./http.ts";
import { respond, type Answers } from "./respond.ts";
import { Store } from "./services.ts";
import { SESSION_COOKIE, createSession, sessionCookieOptions } from "./session.ts";
import type { Account, ServerStore } from "./store.ts";
import { hashToken } from "./tokens.ts";

// The emailed link opens /sign-in, which has no side effects (mail scanners such as Safe Links,
// Proofpoint and Mimecast fetch every URL before the parent does); its button POSTs here.

// A form on another site must not be able to sign this browser in to the attacker's account
// (login CSRF: the attacker asks for a link to their own address and posts its token here).
// Sec-Fetch-Site says so. A browser that does not send it (an old one, or any browser over plain
// http on a non-localhost host, such as a phone on the LAN against the dev server) falls back to
// Origin against Host; /sign-in sends Referrer-Policy: same-origin, not no-referrer, so that Origin
// is the real one (under no-referrer a browser sends "Origin: null" on a form POST).
function fromThisSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  return site ? site === "same-origin" : sameOrigin(request);
}

// A relative Location, not NextResponse.redirect(new URL(path, request.url)): behind `next dev
// --hostname 0.0.0.0` request.url says 0.0.0.0, and the parent would land on another origin than
// the one they signed in on (no cookie, no diary there). The browser resolves it against the page.
function back(path: string, params: Record<string, string> = {}): NextResponse {
  const query = new URLSearchParams(params).toString();
  return new NextResponse(null, {
    status: 303,
    headers: {
      Location: query ? `${path}?${query}` : path,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

// The cookie this sign-in replaces is a bearer token for up to 30 days, possibly for another
// account (signing in to a second address on a shared phone): it ends here, after the new session
// exists, so a sign-in that fails keeps the one the browser had. A failure to end it is logged
// and does not block the sign-in the parent just completed.
async function endReplacedSession(store: ServerStore, cookie: string | undefined): Promise<void> {
  if (!cookie) return;
  try {
    await store.deleteSession(hashToken(cookie));
  } catch (error) {
    console.error("[naptap] could not end the previous session", error instanceof Error ? error.message : error);
  }
}

// The database (not the link) is the problem and the token was not used up: the page offers the
// same button again, instead of a blank 500 or a wrong "link no longer valid". Plain async on
// purpose (ADR 0004): this throw has an answer, and Effect here only lets a throw be a 500.
async function useToken(store: ServerStore, token: string): Promise<Account | null | "db-error"> {
  try {
    return await store.consumeLoginToken(hashToken(token), Date.now());
  } catch (error) {
    console.error("[naptap] sign-in failed", error instanceof Error ? error.message : error);
    return "db-error";
  }
}

// The redirect home with the new session cookie, or null when the session could not be made. The
// token is spent by then, so the page asks for a new link rather than offering a retry.
async function signIn(store: ServerStore, accountId: string, replaced: string | undefined): Promise<NextResponse | null> {
  try {
    const response = back("/");
    response.cookies.set(SESSION_COOKIE, await createSession(store, accountId), sessionCookieOptions());
    await endReplacedSession(store, replaced);
    return response;
  } catch (error) {
    console.error("[naptap] sign-in failed after the link was used", error instanceof Error ? error.message : error);
    return null;
  }
}

class CrossSite extends Data.TaggedError("CrossSite") {}
class LinkFailed extends Data.TaggedError("LinkFailed") {}
class DatabaseDown extends Data.TaggedError("DatabaseDown")<{ token: string }> {}
class SessionFailed extends Data.TaggedError("SessionFailed") {}

type VerifyFailure = CrossSite | LinkFailed | DatabaseDown | SessionFailed;

const answers: Answers<VerifyFailure> = {
  CrossSite: () => new Response(null, { status: 403 }),
  // A spent or unknown link goes back to the page that can say so (nothing reads a query on "/").
  LinkFailed: () => back("/sign-in", { failed: "1" }),
  DatabaseDown: ({ token }) => back("/sign-in", { token, error: "1" }),
  SessionFailed: () => back("/sign-in", { failed: "1" }),
};

const count = (outcome: VerifyOutcome) =>
  Effect.flatMap(Store, (store) => Effect.promise(() => recordOutcome("signin.verify", outcome, Date.now(), store)));

const verify = (request: NextRequest) =>
  Effect.gen(function* () {
    const store = yield* Store;
    if (!fromThisSite(request)) {
      yield* count("cross-site");
      return yield* Effect.fail(new CrossSite());
    }
    const form = yield* Effect.promise(() => request.formData().catch(() => null));
    const token = form?.get("token");
    if (typeof token !== "string" || !token) {
      yield* count("link-failed");
      return yield* Effect.fail(new LinkFailed());
    }
    const account = yield* Effect.promise(() => useToken(store, token));
    if (account === "db-error") {
      yield* count("db-error");
      return yield* Effect.fail(new DatabaseDown({ token }));
    }
    if (!account) {
      yield* count("link-failed");
      return yield* Effect.fail(new LinkFailed());
    }
    const response = yield* Effect.promise(() => signIn(store, account.id, request.cookies.get(SESSION_COOKIE)?.value));
    if (!response) {
      yield* count("session-error");
      return yield* Effect.fail(new SessionFailed());
    }
    yield* count("signed-in");
    return response;
  });

// The token is used up here, a session cookie is set, and the parent lands back in the app.
// 303 turns the browser's follow-up into a GET.
export function verifyRoute(services: Layer.Layer<Store>) {
  return (request: NextRequest) => respond({ enabled: cloudBackupEnabled, services }, verify(request), answers);
}
