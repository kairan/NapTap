import "server-only";
import { cookies, headers } from "next/headers";
import { clientIpBucket } from "./client-ip.ts";
import { isProduction } from "./environment.ts";
import { getStore } from "./index.ts";
import type { Account, ServerStore } from "./store.ts";
import { SESSION_TTL_MS, hashToken, newToken } from "./tokens.ts";

export const SESSION_COOKIE = "naptap_session";

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  };
}

/** Stores a new session for the account and returns the cookie value to send. */
export async function createSession(store: ServerStore, accountId: string, now = Date.now()): Promise<string> {
  const token = newToken();
  await store.createSession(accountId, hashToken(token), now + SESSION_TTL_MS);
  return token;
}

/**
 * Writes the cookie for a session that has already been stored, and ends any session the previous
 * cookie held. Deleting the replaced session is best-effort so it never blocks a completed sign-in.
 */
export async function installSessionCookie(token: string, store = getStore()): Promise<void> {
  const cookieStore = await cookies();
  const replaced = cookieStore.get(SESSION_COOKIE)?.value;
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());
  if (!replaced) return;
  try {
    await store.deleteSession(hashToken(replaced));
  } catch (error) {
    console.error("[naptap] could not end the previous session", error instanceof Error ? error.message : error);
  }
}

/**
 * Starts a new session for `accountId`, writes its cookie, and ends any session the previous
 * cookie held.
 */
export async function startSession(accountId: string, store = getStore()): Promise<void> {
  const token = await createSession(store, accountId);
  await installSessionCookie(token, store);
}

export async function currentAccount(store = getStore()): Promise<Account | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return store.accountForSession(hashToken(token), Date.now());
}

export async function endSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) await getStore().deleteSession(hashToken(token));
  cookieStore.delete(SESSION_COOKIE);
}

/**
 * Public origin used in sign-in emails (for the privacy note link): NAPTAP_PUBLIC_URL, else
 * (outside production) the host of this request. In production it is null without
 * NAPTAP_PUBLIC_URL (a Vercel Preview aside, below), or when that is not an `https://` origin:
 * an emailed URL must not be built from a request header, and a value with no scheme would put
 * a relative URL in the mail.
 *
 * A Vercel Preview runs with NODE_ENV=production but has one address per branch, so each Preview
 * uses its own branch address (`VERCEL_BRANCH_URL`, set by the platform at build and run time,
 * never read from the request).
 */
export async function publicOrigin(): Promise<string | null> {
  const configured = process.env.NAPTAP_PUBLIC_URL?.trim().replace(/\/+$/, "");
  const production = isProduction();
  if (configured) {
    return (production ? /^https:\/\/[^/\s]+$/ : /^https?:\/\/[^/\s]+$/).test(configured) ? configured : null;
  }
  if (production) return previewBranchOrigin();
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}

function previewBranchOrigin(): string | null {
  if (process.env.VERCEL_ENV !== "preview") return null;
  const host = process.env.VERCEL_BRANCH_URL?.trim();
  return host && /^[a-z0-9.-]+\.vercel\.app$/.test(host) ? `https://${host}` : null;
}

/** The network of this request, for the sign-in limit (client-ip.ts says which headers it trusts). */
export async function requestIpBucket(): Promise<string> {
  const requestHeaders = await headers();
  return clientIpBucket((name) => requestHeaders.get(name));
}
