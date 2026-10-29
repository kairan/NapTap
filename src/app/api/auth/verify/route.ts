import { NextResponse, type NextRequest } from "next/server";
import { cloudBackupEnabled } from "@/backup/flag";
import { getStore } from "@/backup/server";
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

// The token is used up here, a session cookie is set, and the parent lands back in the app.
// 303 turns the browser's follow-up into a GET.
export async function POST(request: NextRequest) {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  const form = await request.formData().catch(() => null);
  const token = form?.get("token");
  const account =
    typeof token === "string" && token ? await getStore().consumeLoginToken(hashToken(token), Date.now()) : null;
  // A spent or unknown link goes back to the page that can say so (nothing reads a query on "/").
  if (!account) return NextResponse.redirect(new URL("/entrar?failed=1", request.url), 303);
  const response = NextResponse.redirect(new URL("/", request.url), 303);
  response.cookies.set(SESSION_COOKIE, await createSession(account.id), sessionCookieOptions());
  response.headers.set("Cache-Control", "no-store");
  return response;
}
