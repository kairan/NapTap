"use server";

import { getStore } from "../backup/server/index.ts";
import { currentAccount } from "../backup/server/session.ts";
import { hashToken, newToken } from "../backup/server/tokens.ts";
import { assistantInboxEnabled } from "./flag.ts";

export type CreateKeyResult = { ok: true; key: string } | { ok: false };

// Server Actions are public endpoints: each checks the session itself. The key is returned
// once, here, and only its hash is stored (ADR 0002, section 2). Making a new key revokes
// the old one.
export async function createAssistantKeyAction(): Promise<CreateKeyResult> {
  if (!assistantInboxEnabled()) return { ok: false };
  const account = await currentAccount();
  if (!account) return { ok: false };
  const key = newToken();
  const stored = await getStore().createInboxKey(account.id, hashToken(key), Date.now());
  return stored ? { ok: true, key } : { ok: false };
}

export async function revokeAssistantKeyAction(): Promise<{ ok: boolean }> {
  if (!assistantInboxEnabled()) return { ok: false };
  const account = await currentAccount();
  if (!account) return { ok: false };
  await getStore().revokeInboxKey(account.id);
  return { ok: true };
}
