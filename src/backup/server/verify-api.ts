import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { recordOutcome } from "@/alerts/record";
import { cloudBackupEnabled } from "../flag.ts";
import { sameOrigin } from "./http.ts";
import { getStore } from "./index.ts";
import { SESSION_COOKIE, createSession, sessionCookieOptions } from "./session.ts";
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
async function endReplacedSession(cookie: string | undefined): Promise<void> {
  if (!cookie) return;
  try {
    await getStore().deleteSession(hashToken(cookie));
  } catch (error) {
    console.error("[naptap] could not end the previous session", error instanceof Error ? error.message : error);
  }
}

// The token is used up here, a session cookie is set, and the parent lands back in the app.
// 303 turns the browser's follow-up into a GET.
export async function verifyRequest(request: NextRequest): Promise<Response> {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  if (!fromThisSite(request)) {
    await recordOutcome("signin.verify", "cross-site");
    return new Response(null, { status: 403 });
  }
  const form = await request.formData().catch(() => null);
  const token = form?.get("token");
  if (typeof token !== "string" || !token) {
    await recordOutcome("signin.verify", "link-failed");
    return back("/sign-in", { failed: "1" });
  }
  let account;
  try {
    account = await getStore().consumeLoginToken(hashToken(token), Date.now());
  } catch (error) {
    // The database (not the link) is the problem and the token was not used up: the page offers
    // the same button again, instead of a blank 500 or a wrong "link no longer valid".
    console.error("[naptap] sign-in failed", error instanceof Error ? error.message : error);
    await recordOutcome("signin.verify", "db-error");
    return back("/sign-in", { token, error: "1" });
  }
  // A spent or unknown link goes back to the page that can say so (nothing reads a query on "/").
  if (!account) {
    await recordOutcome("signin.verify", "link-failed");
    return back("/sign-in", { failed: "1" });
  }
  try {
    const response = back("/");
    response.cookies.set(SESSION_COOKIE, await createSession(account.id), sessionCookieOptions());
    await endReplacedSession(request.cookies.get(SESSION_COOKIE)?.value);
    await recordOutcome("signin.verify", "signed-in");
    return response;
  } catch (error) {
    // The token is spent by now, so "try again" with it would only fail: ask for a new link.
    console.error("[naptap] sign-in failed after the link was used", error instanceof Error ? error.message : error);
    await recordOutcome("signin.verify", "session-error");
    return back("/sign-in", { failed: "1" });
  }
}
