import {
  ackInboxOn,
  cleanupInboxData,
  emptyInboxData,
  listInboxOn,
  postInboxOn,
  tombstoneId,
  tombstoneKey,
  type AccountData,
} from "../../inbox/server/inbox-store.ts";
import type { DaybookEntry } from "../../daybook/types.ts";
import type { SqlClient, SqlExecutor } from "./sql.ts";
import type { Account, Backup, BackupStore, CleanupCounts, PutResult } from "./store.ts";

function asInt(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function asIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function asMs(value: unknown): number {
  return asInt(value);
}

function asEntry(value: unknown): DaybookEntry {
  return (typeof value === "string" ? JSON.parse(value) : value) as DaybookEntry;
}

async function lockAccount(client: SqlClient, accountId: string): Promise<Account | null> {
  const result = await client.query<{ id: string; email: string }>(
    "SELECT id, email FROM accounts WHERE id = $1 FOR UPDATE",
    [accountId],
  );
  const row = result.rows[0];
  return row ? { id: row.id, email: row.email } : null;
}

async function loadSlice(client: SqlClient, account: Account): Promise<AccountData> {
  const data: AccountData = {
    accounts: { [account.id]: { id: account.id, email: account.email, createdAt: "" } },
    ...emptyInboxData(),
  };

  const items = await client.query<{
    id: string;
    batch_id: string;
    entry: unknown;
    entry_hash: string;
    heard: string | null;
    created_at: unknown;
    expires_at: unknown;
  }>(
    "SELECT id, batch_id, entry, entry_hash, heard, created_at, expires_at FROM inbox_items WHERE account_id = $1 ORDER BY seq, id",
    [account.id],
  );
  data.inboxItems[account.id] = items.rows.map((row) => ({
    id: row.id,
    batchId: row.batch_id,
    entry: asEntry(row.entry),
    entryHash: row.entry_hash,
    ...(row.heard == null ? {} : { heard: row.heard }),
    createdAt: asMs(row.created_at),
    expiresAt: asMs(row.expires_at),
  }));

  const tombs = await client.query<{
    id: string;
    entry_hash: string;
    status: "applied" | "skipped" | "discarded" | "expired";
    created_at: unknown;
  }>("SELECT id, entry_hash, status, created_at FROM inbox_tombstones WHERE account_id = $1", [account.id]);
  const tombstones: AccountData["inboxTombstones"][string] = {};
  for (const row of tombs.rows) {
    tombstones[tombstoneKey(row.id)] = {
      entryHash: row.entry_hash,
      status: row.status,
      createdAt: asMs(row.created_at),
    };
  }
  data.inboxTombstones[account.id] = tombstones;

  const rates = await client.query<{ kind: "post" | "item"; at: unknown }>(
    "SELECT kind, at FROM inbox_rate WHERE account_id = $1",
    [account.id],
  );
  const rate = { posts: [] as number[], items: [] as number[] };
  for (const row of rates.rows) {
    if (row.kind === "post") rate.posts.push(asMs(row.at));
    else rate.items.push(asMs(row.at));
  }
  data.inboxRate[account.id] = rate;

  const expired = await client.query<{ id: string; heard: string | null }>(
    "SELECT id, heard FROM inbox_expired WHERE account_id = $1 ORDER BY seq, id",
    [account.id],
  );
  data.inboxExpired[account.id] = expired.rows.map((row) => ({
    id: row.id,
    ...(row.heard == null ? {} : { heard: row.heard }),
  }));

  return data;
}

async function saveSlice(client: SqlClient, accountId: string, data: AccountData): Promise<void> {
  await client.query("DELETE FROM inbox_items WHERE account_id = $1", [accountId]);
  await client.query("DELETE FROM inbox_tombstones WHERE account_id = $1", [accountId]);
  await client.query("DELETE FROM inbox_rate WHERE account_id = $1", [accountId]);
  await client.query("DELETE FROM inbox_expired WHERE account_id = $1", [accountId]);

  const items = data.inboxItems[accountId] ?? [];
  for (const [seq, row] of items.entries()) {
    await client.query(
      `INSERT INTO inbox_items
        (account_id, id, batch_id, entry, entry_hash, heard, created_at, expires_at, seq)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9)`,
      [
        accountId,
        row.id,
        row.batchId,
        JSON.stringify(row.entry),
        row.entryHash,
        row.heard ?? null,
        row.createdAt,
        row.expiresAt,
        seq,
      ],
    );
  }

  for (const [key, tombstone] of Object.entries(data.inboxTombstones[accountId] ?? {})) {
    await client.query(
      `INSERT INTO inbox_tombstones (account_id, id, entry_hash, status, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [accountId, tombstoneId(key), tombstone.entryHash, tombstone.status, tombstone.createdAt],
    );
  }

  const rate = data.inboxRate[accountId];
  if (rate) {
    for (const at of rate.posts) {
      await client.query("INSERT INTO inbox_rate (account_id, kind, at) VALUES ($1, 'post', $2)", [
        accountId,
        at,
      ]);
    }
    for (const at of rate.items) {
      await client.query("INSERT INTO inbox_rate (account_id, kind, at) VALUES ($1, 'item', $2)", [
        accountId,
        at,
      ]);
    }
  }

  const expired = data.inboxExpired[accountId] ?? [];
  for (const [seq, item] of expired.entries()) {
    await client.query("INSERT INTO inbox_expired (account_id, id, heard, seq) VALUES ($1, $2, $3, $4)", [
      accountId,
      item.id,
      item.heard ?? null,
      seq,
    ]);
  }
}

function backupOf(row: {
  version: unknown;
  body_hash: string;
  body: string;
  updated_at: Date | string;
}): Backup {
  return {
    version: asInt(row.version),
    bodyHash: row.body_hash,
    body: row.body,
    updatedAt: asIso(row.updated_at),
  };
}

/**
 * Postgres implementation of BackupStore. One snapshot per account, hashed tokens, the
 * phone as the only writer. Callers pass a pool (Neon in production, pg-mem in tests).
 */
export function createPostgresStore(
  sql: SqlExecutor,
  newId: () => string = () => crypto.randomUUID(),
): BackupStore {
  // One operation at a time in this process, matching the JSON store, so the first of two
  // same-base uploads wins here too. SELECT FOR UPDATE serializes across instances.
  let queue: Promise<unknown> = Promise.resolve();

  function run<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  }

  return {
    accountForEmail: (email) =>
      run(async () => {
        const result = await sql.query<{ id: string; email: string }>(
          `INSERT INTO accounts (id, email, created_at)
           VALUES ($1, $2, now())
           ON CONFLICT (email) DO UPDATE SET email = accounts.email
           RETURNING id, email`,
          [newId(), email],
        );
        const row = result.rows[0];
        return { id: row.id, email: row.email };
      }),
    claimLinkRequest: (email, now, windowMs) =>
      run(() =>
        sql.transaction(async (client) => {
          await client.query("DELETE FROM link_requests WHERE requested_at <= $1", [now - windowMs]);
          const last = await client.query<{ requested_at: unknown }>(
            "SELECT requested_at FROM link_requests WHERE email = $1",
            [email],
          );
          const at = last.rows[0] ? asMs(last.rows[0].requested_at) : undefined;
          if (at !== undefined && now - at < windowMs) return false;
          await client.query(
            `INSERT INTO link_requests (email, requested_at) VALUES ($1, $2)
             ON CONFLICT (email) DO UPDATE SET requested_at = $2`,
            [email, now],
          );
          return true;
        }),
      ),
    saveLoginToken: (accountId, tokenHash, expiresAt) =>
      run(async () => {
        await sql.query(
          `INSERT INTO login_tokens (token_hash, account_id, expires_at)
           VALUES ($1, $2, $3)
           ON CONFLICT (token_hash) DO UPDATE SET account_id = $2, expires_at = $3`,
          [tokenHash, accountId, expiresAt],
        );
      }),
    consumeLoginToken: (tokenHash, now) =>
      run(() =>
        sql.transaction(async (client) => {
          const token = await client.query<{ account_id: string; expires_at: unknown }>(
            "DELETE FROM login_tokens WHERE token_hash = $1 RETURNING account_id, expires_at",
            [tokenHash],
          );
          const row = token.rows[0];
          if (!row || asMs(row.expires_at) <= now) return null;
          const account = await client.query<{ id: string; email: string }>(
            "SELECT id, email FROM accounts WHERE id = $1",
            [row.account_id],
          );
          const found = account.rows[0];
          return found ? { id: found.id, email: found.email } : null;
        }),
      ),
    createSession: (accountId, tokenHash, expiresAt) =>
      run(async () => {
        await sql.query(
          `INSERT INTO sessions (token_hash, account_id, expires_at)
           VALUES ($1, $2, $3)
           ON CONFLICT (token_hash) DO UPDATE SET account_id = $2, expires_at = $3`,
          [tokenHash, accountId, expiresAt],
        );
      }),
    accountForSession: (tokenHash, now) =>
      run(() =>
        sql.transaction(async (client) => {
          const session = await client.query<{ account_id: string; expires_at: unknown }>(
            "SELECT account_id, expires_at FROM sessions WHERE token_hash = $1",
            [tokenHash],
          );
          const row = session.rows[0];
          if (!row) return null;
          if (asMs(row.expires_at) <= now) {
            await client.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
            return null;
          }
          const account = await client.query<{ id: string; email: string }>(
            "SELECT id, email FROM accounts WHERE id = $1",
            [row.account_id],
          );
          const found = account.rows[0];
          return found ? { id: found.id, email: found.email } : null;
        }),
      ),
    deleteSession: (tokenHash) =>
      run(async () => {
        await sql.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
      }),
    getBackup: (accountId) =>
      run(async () => {
        const result = await sql.query<{
          version: unknown;
          body_hash: string;
          body: string;
          updated_at: Date | string;
        }>("SELECT version, body_hash, body, updated_at FROM backups WHERE account_id = $1", [accountId]);
        const row = result.rows[0];
        return row ? backupOf(row) : null;
      }),
    putBackup: (accountId, baseVersion, hash, body, now) =>
      run(() =>
        sql.transaction(async (client): Promise<PutResult> => {
          const account = await lockAccount(client, accountId);
          if (!account) return { ok: false, noAccount: true };
          const current = await client.query<{
            version: unknown;
            body_hash: string;
            body: string;
            updated_at: Date | string;
          }>("SELECT version, body_hash, body, updated_at FROM backups WHERE account_id = $1 FOR UPDATE", [
            accountId,
          ]);
          const row = current.rows[0];
          if (row && row.body_hash === hash) return { ok: true, version: asInt(row.version) };
          const currentVersion = row ? asInt(row.version) : 0;
          if (currentVersion !== baseVersion) {
            return { ok: false, version: currentVersion, backup: row ? backupOf(row) : null };
          }
          const version = currentVersion + 1;
          const updatedAt = new Date(now).toISOString();
          if (row) {
            await client.query(
              "UPDATE backups SET version = $2, body_hash = $3, body = $4, updated_at = $5 WHERE account_id = $1",
              [accountId, version, hash, body, updatedAt],
            );
          } else {
            await client.query(
              "INSERT INTO backups (account_id, version, body_hash, body, updated_at) VALUES ($1, $2, $3, $4, $5)",
              [accountId, version, hash, body, updatedAt],
            );
          }
          return { ok: true, version };
        }),
      ),
    deleteAccount: (accountId) =>
      run(async () => {
        await sql.query("DELETE FROM accounts WHERE id = $1", [accountId]);
      }),
    createInboxKey: (accountId, tokenHash, now) =>
      run(() =>
        sql.transaction(async (client) => {
          const account = await lockAccount(client, accountId);
          if (!account) return false;
          await client.query(
            `INSERT INTO inbox_keys (account_id, token_hash, created_at)
             VALUES ($1, $2, $3)
             ON CONFLICT (account_id) DO UPDATE SET token_hash = $2, created_at = $3`,
            [accountId, tokenHash, now],
          );
          return true;
        }),
      ),
    revokeInboxKey: (accountId) =>
      run(async () => {
        await sql.query("DELETE FROM inbox_keys WHERE account_id = $1", [accountId]);
      }),
    inboxKeyCreatedAt: (accountId) =>
      run(async () => {
        const result = await sql.query<{ created_at: unknown }>(
          `SELECT k.created_at
           FROM accounts a
           LEFT JOIN inbox_keys k ON k.account_id = a.id
           WHERE a.id = $1`,
          [accountId],
        );
        const row = result.rows[0];
        return row?.created_at == null ? null : asMs(row.created_at);
      }),
    accountForInboxKey: (tokenHash) =>
      run(async () => {
        const result = await sql.query<{ id: string; email: string }>(
          `SELECT a.id, a.email
           FROM inbox_keys k
           JOIN accounts a ON a.id = k.account_id
           WHERE k.token_hash = $1`,
          [tokenHash],
        );
        const row = result.rows[0];
        return row ? { id: row.id, email: row.email } : null;
      }),
    postInbox: (accountId, items, now) =>
      run(() =>
        sql.transaction(async (client) => {
          const account = await lockAccount(client, accountId);
          if (!account) return { ok: false, reason: "no-account" as const };
          const data = await loadSlice(client, account);
          const result = postInboxOn(data, accountId, items, now, newId);
          await saveSlice(client, accountId, data);
          return result;
        }),
      ),
    listInbox: (accountId, now) =>
      run(() =>
        sql.transaction(async (client) => {
          const account = await lockAccount(client, accountId);
          if (!account) return { items: [], expired: [] };
          const data = await loadSlice(client, account);
          const result = listInboxOn(data, accountId, now);
          await saveSlice(client, accountId, data);
          return result;
        }),
      ),
    ackInbox: (accountId, acks, now, recorded = []) =>
      run(() =>
        sql.transaction(async (client) => {
          const account = await lockAccount(client, accountId);
          if (!account) return 0;
          const data = await loadSlice(client, account);
          const removed = ackInboxOn(data, accountId, acks, now, recorded);
          await saveSlice(client, accountId, data);
          return removed;
        }),
      ),
    cleanupExpired: (now) =>
      run(() =>
        sql.transaction(async (client): Promise<CleanupCounts> => {
          const tokens = await client.query("DELETE FROM login_tokens WHERE expires_at <= $1 RETURNING token_hash", [
            now,
          ]);
          const sessions = await client.query("DELETE FROM sessions WHERE expires_at <= $1 RETURNING token_hash", [
            now,
          ]);
          const accounts = await client.query<{ id: string; email: string }>("SELECT id, email FROM accounts");
          const inbox = emptyInboxData();
          const data: AccountData = { accounts: {}, ...inbox };
          for (const account of accounts.rows) {
            data.accounts[account.id] = { id: account.id, email: account.email, createdAt: "" };
            const slice = await loadSlice(client, account);
            data.inboxItems[account.id] = slice.inboxItems[account.id] ?? [];
            data.inboxTombstones[account.id] = slice.inboxTombstones[account.id] ?? {};
            data.inboxRate[account.id] = slice.inboxRate[account.id] ?? { posts: [], items: [] };
            data.inboxExpired[account.id] = slice.inboxExpired[account.id] ?? [];
          }
          const counts = cleanupInboxData(data, now);
          for (const account of accounts.rows) {
            await saveSlice(client, account.id, data);
          }
          return { tokens: tokens.rows.length, sessions: sessions.rows.length, ...counts };
        }),
      ),
  };
}
