import { NextResponse, type NextRequest } from "next/server";
import { cloudBackupEnabled } from "@/backup/flag";
import { getStore } from "@/backup/server";
import { SESSION_COOKIE, createSession, sessionCookieOptions } from "@/backup/server/session";
import { hashToken } from "@/backup/server/tokens";

// Opening a magic link: the token is used up here, a session cookie is set, and the
// parent lands back in the app.
export async function GET(request: NextRequest) {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  const token = request.nextUrl.searchParams.get("token");
  const account = token ? await getStore().consumeLoginToken(hashToken(token), Date.now()) : null;
  if (!account) return NextResponse.redirect(new URL("/sky?signin=failed", request.url));
  const response = NextResponse.redirect(new URL("/sky", request.url));
  response.cookies.set(SESSION_COOKIE, await createSession(account.id), sessionCookieOptions());
  response.headers.set("Cache-Control", "no-store");
  return response;
}
