import "server-only";
import { assistantInboxEnabled } from "../../inbox/flag.ts";
import { cloudBackupEnabled } from "../flag.ts";
import { getStore } from "./index.ts";
import { currentAccount } from "./session.ts";

/** GET /api/session: whether this browser is signed in, and to which account. */
export async function sessionRequest(): Promise<Response> {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  const account = await currentAccount();
  let body: Record<string, unknown> = { signedIn: false };
  if (account) {
    body = { signedIn: true, accountId: account.id, email: account.email };
    // Conta says whether the assistant has a key, never the key (ADR 0002, section 2).
    if (assistantInboxEnabled()) {
      const createdAt = await getStore().inboxKeyCreatedAt(account.id);
      body.assistantKey = createdAt === null ? null : { createdAt: new Date(createdAt).toISOString() };
    }
  }
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
