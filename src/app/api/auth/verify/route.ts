import { NextResponse, type NextRequest } from "next/server";
import { cloudBackupEnabled } from "@/backup/flag";
import { getStore } from "@/backup/server";
import { sameOrigin } from "@/backup/server/backup-api";
import { SESSION_COOKIE, createSession, sessionCookieOptions } from "@/backup/server/session";
import { hashToken } from "@/backup/server/tokens";

// Opening a magic link has no side effects: mail scanners (Safe Links, Proofpoint, Mimecast)
// fetch every URL in a message before the parent does, and a GET that used the token up would
// leave the parent with a dead link. The emailed link goes to /entrar, whose button POSTs here.
// A GET here only forwards to that page, so links already in inboxes keep working.
export function GET(request: NextRequest) {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  const target = new URL("/entrar", request.url);
  const token = request.nextUrl.searchParams.get("token");
  if (token) target.searchParams.set("token", token);
  const response = NextResponse.redirect(target);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

// A form on another site must not be able to sign this browser in to the attacker's account
// (login CSRF: the attacker asks for a link to their own address and posts its token here).
// Sec-Fetch-Site says so. A browser that does not send it (an old one, or any browser over plain
// http on a non-localhost host, such as a phone on the LAN against the dev server) falls back to
// Origin against Host; /entrar sends Referrer-Policy: same-origin, not no-referrer, so that Origin
// is the real one (under no-referrer a browser sends "Origin: null" on a form POST).
function fromThisSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  return site ? site === "same-origin" : sameOrigin(request);
}

function back(request: Request, path: string, params: Record<string, string> = {}): NextResponse {
  const target = new URL(path, request.url);
  for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
  const response = NextResponse.redirect(target, 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

// The token is used up here, a session cookie is set, and the parent lands back in the app.
// 303 turns the browser's follow-up into a GET.
export async function POST(request: NextRequest) {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  if (!fromThisSite(request)) return new Response(null, { status: 403 });
  const form = await request.formData().catch(() => null);
  const token = form?.get("token");
  if (typeof token !== "string" || !token) return back(request, "/entrar", { failed: "1" });
  let account;
  try {
    account = await getStore().consumeLoginToken(hashToken(token), Date.now());
  } catch (error) {
    // The database (not the link) is the problem and the token was not used up: the page offers
    // the same button again, instead of a blank 500 or a wrong "link no longer valid".
    console.error("[naptap] sign-in failed", error instanceof Error ? error.message : error);
    return back(request, "/entrar", { token, error: "1" });
  }
  // A spent or unknown link goes back to the page that can say so (nothing reads a query on "/").
  if (!account) return back(request, "/entrar", { failed: "1" });
  try {
    const response = back(request, "/");
    response.cookies.set(SESSION_COOKIE, await createSession(account.id), sessionCookieOptions());
    return response;
  } catch (error) {
    // The token is spent by now, so "try again" with it would only fail: ask for a new link.
    console.error("[naptap] sign-in failed after the link was used", error instanceof Error ? error.message : error);
    return back(request, "/entrar", { failed: "1" });
  }
}
