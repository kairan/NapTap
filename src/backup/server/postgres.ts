import {
  ackInboxOn,
  emptyInboxData,
  listInboxOn,
  postInboxOn,
  sweep,
  tombstoneId,
  tombstoneKey,
  type AccountData,
  type ListInboxResult,
} from "../../inbox/server/inbox-store.ts";
import { HOUR_MS, TOMBSTONE_TTL_MS } from "../../inbox/limits.ts";
import type { LogEntry } from "@/naptap/domain/types.ts";
import { placeholders, type SqlClient, type SqlExecutor } from "./sql.ts";
import {
  LINK_REQUEST_KEPT_MS,
  UNCONFIRMED_ACCOUNT_KEPT_MS,
  SIGN_IN_ATTEMPTS_KEPT_MS,
  linkRequestKey,
  type Account,
  type Backup,
  type BackupStore,
  type CleanupCounts,
  type PutResult,
} from "./store.ts";

function asInt(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function asIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function asEntry(value: unknown): LogEntry {
  return (typeof value === "string" ? JSON.parse(value) : value) as LogEntry;
}

type BackupRow = { version: unknown; body_hash: string; body: string; updated_at: Date | string };

function backupOf(row: BackupRow): Backup {
  return {
    version: asInt(row.version),
    bodyHash: row.body_hash,
    body: row.body,
    updatedAt: asIso(row.updated_at),
  };
}

// Every write to an account's rows holds this lock first, so one account's inbox, snapshot and
// deletion never interleave, in this process or another. NO KEY UPDATE conflicts with itself
// and with DELETE, but not with the key-share lock a sign-in takes to insert a session, so a
// sign-in never waits on an inbox transaction.
async function lockAccount(client: SqlClient, accountId: string): Promise<Account | null> {
  const result = await client.query<{ id: string; email: string }>(
    "SELECT id, email FROM accounts WHERE id = $1 FOR NO KEY UPDATE",
    [accountId],
  );
  const row = result.rows[0];
  return row ? { id: row.id, email: row.email } : null;
}

// --- The inbox ------------------------------------------------------------------------------
//
// The rules of ADR 0002 live in pure functions over an `AccountData` (inbox-store.ts), shared
// with the file and memory stores. Here an account's rows are loaded into one, the function runs,
// and only the difference is written back, so a pull that changes nothing writes nothing and a
// POST writes the rows it adds.

type Load = {
  /** The tombstones to load: those of the ids a POST names. A sweep adds the rest. */
  tombstoneIds?: string[];
  /** The rate stamps still inside their hour. */
  rate?: { now: number };
};

type InboxRows = {
  t: "i" | "x";
  id: string;
  batch_id: string | null;
  entry: unknown;
  entry_hash: string | null;
  heard: string | null;
  created_at: unknown;
  expires_at: unknown;
};

function emptySlice(account: Account): AccountData {
  return {
    accounts: { [account.id]: { id: account.id, email: account.email, createdAt: "" } },
    ...emptyInboxData(),
  };
}

// The pending items and the expiry notices, in one statement: a single snapshot and one round
// trip, which is all a pull that finds nothing to sweep costs.
const ITEMS_AND_NOTICES = `
  SELECT 'i' AS t, id, batch_id, entry, entry_hash, heard, created_at, expires_at, seq
    FROM inbox_items WHERE account_id = $1
  UNION ALL
  SELECT 'x' AS t, id, NULL::text, NULL::text, NULL::text, heard, created_at, NULL::bigint, seq
    FROM inbox_expired WHERE account_id = $1
  ORDER BY t, seq, id`;

function addItemsAndNotices(data: AccountData, accountId: string, rows: InboxRows[]): void {
  data.inboxItems[accountId] = [];
  data.inboxExpired[accountId] = [];
  for (const row of rows) {
    if (row.t === "i") {
      data.inboxItems[accountId].push({
        id: row.id,
        batchId: row.batch_id as string,
        entry: asEntry(row.entry),
        entryHash: row.entry_hash as string,
        ...(row.heard == null ? {} : { heard: row.heard }),
        createdAt: asInt(row.created_at),
        expiresAt: asInt(row.expires_at),
      });
    } else {
      data.inboxExpired[accountId].push({ id: row.id, ...(row.heard == null ? {} : { heard: row.heard }) });
    }
  }
}

async function loadSlice(client: SqlClient, account: Account, load: Load = {}): Promise<AccountData> {
  const data = emptySlice(account);
  const rows = await client.query<InboxRows>(ITEMS_AND_NOTICES, [account.id]);
  addItemsAndNotices(data, account.id, rows.rows);

  const tombstones: AccountData["inboxTombstones"][string] = {};
  const ids = load.tombstoneIds ?? [];
  if (ids.length > 0) {
    const found = await client.query<{
      id: string;
      entry_hash: string;
      status: "applied" | "skipped" | "discarded" | "expired";
      created_at: unknown;
    }>(
      `SELECT id, entry_hash, status, created_at FROM inbox_tombstones
       WHERE account_id = $1 AND id IN (${placeholders(2, ids.length)})`,
      [account.id, ...ids],
    );
    for (const row of found.rows) {
      tombstones[tombstoneKey(row.id)] = {
        entryHash: row.entry_hash,
        status: row.status,
        createdAt: asInt(row.created_at),
      };
    }
  }
  data.inboxTombstones[account.id] = tombstones;

  const rate = { posts: [] as number[], items: [] as number[] };
  if (load.rate) {
    const stamps = await client.query<{ kind: "post" | "item"; at: unknown }>(
      "SELECT kind, at FROM inbox_rate WHERE account_id = $1 AND at > $2",
      [account.id, load.rate.now - HOUR_MS],
    );
    for (const row of stamps.rows) (row.kind === "post" ? rate.posts : rate.items).push(asInt(row.at));
  }
  data.inboxRate[account.id] = rate;
  return data;
}

/** What a slice held when it was loaded, to tell afterwards what the shared functions changed. */
type Loaded = {
  items: Set<string>;
  tombstones: Map<string, string>;
  expired: Set<string>;
  posts: number[];
  stamps: number[];
};

const fingerprint = (row: { entryHash: string; status: string; createdAt: number }) =>
  `${row.entryHash}|${row.status}|${row.createdAt}`;

function remember(data: AccountData, accountId: string): Loaded {
  return {
    items: new Set((data.inboxItems[accountId] ?? []).map((row) => row.id)),
    tombstones: new Map(
      Object.entries(data.inboxTombstones[accountId] ?? {}).map(([key, row]) => [key, fingerprint(row)]),
    ),
    expired: new Set((data.inboxExpired[accountId] ?? []).map((row) => row.id)),
    posts: [...(data.inboxRate[accountId]?.posts ?? [])],
    stamps: [...(data.inboxRate[accountId]?.items ?? [])],
  };
}

/** Stamps in `after` beyond those in `before`, counting repeats: several items share one `now`. */
function addedStamps(before: number[], after: number[]): number[] {
  const seen = new Map<number, number>();
  for (const at of before) seen.set(at, (seen.get(at) ?? 0) + 1);
  const added: number[] = [];
  for (const at of after) {
    const left = seen.get(at) ?? 0;
    if (left > 0) seen.set(at, left - 1);
    else added.push(at);
  }
  return added;
}

async function insertRows(client: SqlClient, table: string, columns: string[], rows: unknown[][], tail = "") {
  if (rows.length === 0) return;
  const values = rows
    .map((row, r) => `(${row.map((_, c) => `$${r * columns.length + c + 1}`).join(", ")})`)
    .join(", ");
  await client.query(`INSERT INTO ${table} (${columns.join(", ")}) VALUES ${values} ${tail}`, rows.flat());
}

/**
 * Writes what the shared functions changed, and nothing else. Rate stamps are only ever dropped
 * by age (the daily cleanup does that, set-based), so only the added ones are written. A new
 * expiry notice is stamped `now`, which is what the 30-day rule counts from.
 */
async function writeDelta(
  client: SqlClient,
  accountId: string,
  before: Loaded,
  after: AccountData,
  now: number,
): Promise<void> {
  const items = after.inboxItems[accountId] ?? [];
  const keptIds = new Set(items.map((row) => row.id));
  const gone = [...before.items].filter((id) => !keptIds.has(id));
  if (gone.length > 0) {
    await client.query(
      `DELETE FROM inbox_items WHERE account_id = $1 AND id IN (${placeholders(2, gone.length)})`,
      [accountId, ...gone],
    );
  }
  await insertRows(
    client,
    "inbox_items",
    ["account_id", "id", "batch_id", "entry", "entry_hash", "heard", "created_at", "expires_at"],
    items
      .filter((row) => !before.items.has(row.id))
      .map((row) => [
        accountId,
        row.id,
        row.batchId,
        JSON.stringify(row.entry),
        row.entryHash,
        row.heard ?? null,
        row.createdAt,
        row.expiresAt,
      ]),
  );

  const tombstones = after.inboxTombstones[accountId] ?? {};
  const forgotten = [...before.tombstones.keys()].filter((key) => !(key in tombstones));
  if (forgotten.length > 0) {
    await client.query(
      `DELETE FROM inbox_tombstones WHERE account_id = $1 AND id IN (${placeholders(2, forgotten.length)})`,
      [accountId, ...forgotten.map(tombstoneId)],
    );
  }
  await insertRows(
    client,
    "inbox_tombstones",
    ["account_id", "id", "entry_hash", "status", "created_at"],
    Object.entries(tombstones)
      .filter(([key, row]) => before.tombstones.get(key) !== fingerprint(row))
      .map(([key, row]) => [accountId, tombstoneId(key), row.entryHash, row.status, row.createdAt]),
    "ON CONFLICT (account_id, id) DO UPDATE SET entry_hash = EXCLUDED.entry_hash, status = EXCLUDED.status, created_at = EXCLUDED.created_at",
  );

  const rate = after.inboxRate[accountId] ?? { posts: [], items: [] };
  await insertRows(client, "inbox_rate", ["account_id", "kind", "at"], [
    ...addedStamps(before.posts, rate.posts).map((at) => [accountId, "post", at]),
    ...addedStamps(before.stamps, rate.items).map((at) => [accountId, "item", at]),
  ]);

  const notices = after.inboxExpired[accountId] ?? [];
  const keptNotices = new Set(notices.map((row) => row.id));
  const dropped = [...before.expired].filter((id) => !keptNotices.has(id));
  if (dropped.length > 0) {
    await client.query(
      `DELETE FROM inbox_expired WHERE account_id = $1 AND id IN (${placeholders(2, dropped.length)})`,
      [accountId, ...dropped],
    );
  }
  await insertRows(
    client,
    "inbox_expired",
    ["account_id", "id", "heard", "created_at"],
    notices.filter((row) => !before.expired.has(row.id)).map((row) => [accountId, row.id, row.heard ?? null, now]),
  );
}

// One account's inbox, changed under its lock and written as a difference.
async function changeInbox<T>(
  sql: SqlExecutor,
  accountId: string,
  now: number,
  load: Load,
  change: (data: AccountData) => T,
): Promise<T | null> {
  return sql.transaction(async (client) => {
    const account = await lockAccount(client, accountId);
    if (!account) return null;
    const data = await loadSlice(client, account, load);
    const before = remember(data, accountId);
    const result = change(data);
    await writeDelta(client, accountId, before, data, now);
    return result;
  });
}

// --- Cleanup --------------------------------------------------------------------------------

const CLEANUP_BATCH = 200;
// Stay inside the route's maxDuration (60 s); what is left is taken by the next run.
const CLEANUP_BUDGET_MS = 40_000;

async function count(sql: SqlExecutor, text: string, values: unknown[]): Promise<number> {
  return (await sql.query(text, values)).rowCount;
}

/**
 * Postgres implementation of BackupStore. One snapshot per account, hashed tokens, the
 * phone as the only writer. Callers pass an executor (Neon in production, pg-mem or a real
 * server in tests).
 *
 * There is no queue in this process: the row locks decide, so a second instance, or a second
 * request on this one, is as safe as the first, and a slow statement waits for nobody else.
 */
export function createPostgresStore(
  sql: SqlExecutor,
  newId: () => string = () => crypto.randomUUID(),
): BackupStore {
  return {
    async accountForEmail(email) {
      // Insert, then read: an insert that lost the race to another request returns no row,
      // and the winner's row is visible to the statement after, not to a CTE in this one.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const inserted = await sql.query<{ id: string; email: string }>(
          `INSERT INTO accounts (id, email, created_at) VALUES ($1, $2, now())
           ON CONFLICT (email) DO NOTHING RETURNING id, email`,
          [newId(), email],
        );
        const found =
          inserted.rows[0] ??
          (await sql.query<{ id: string; email: string }>("SELECT id, email FROM accounts WHERE email = $1", [email]))
            .rows[0];
        if (found) return { id: found.id, email: found.email };
      }
      throw new Error("could not create or find the account");
    },
    async claimLinkRequest(email, now, windowMs) {
      // One statement, so of any number of overlapping calls only one finds the row clear.
      const claimed = await sql.query(
        `INSERT INTO link_requests (email_hash, requested_at) VALUES ($1, $2)
         ON CONFLICT (email_hash) DO UPDATE SET requested_at = EXCLUDED.requested_at
           WHERE link_requests.requested_at <= $3
         RETURNING 1 AS claimed`,
        [linkRequestKey(email), now, now - windowMs],
      );
      return claimed.rowCount === 1;
    },
    claimSignInAttempt: (ipKey, now, limits) =>
      sql.transaction(async (client) => {
        // Counting and inserting must be one step, or two requests could both see room for one
        // more. The gate row is the lock; it is created on first use.
        await client.query("INSERT INTO signin_gate (id) VALUES (1) ON CONFLICT DO NOTHING");
        await client.query("SELECT id FROM signin_gate WHERE id = 1 FOR UPDATE");
        await client.query("DELETE FROM signin_attempts WHERE at <= $1", [now - SIGN_IN_ATTEMPTS_KEPT_MS]);
        const counted = await client.query<{ network: string; hour: string; day: string }>(
          `SELECT
             COALESCE(SUM(CASE WHEN ip_hash = $1 AND at > $2 THEN 1 ELSE 0 END), 0) AS network,
             COALESCE(SUM(CASE WHEN at > $3 THEN 1 ELSE 0 END), 0) AS hour,
             COUNT(*) AS day
           FROM signin_attempts`,
          [ipKey, now - limits.ipWindowMs, now - HOUR_MS],
        );
        const row = counted.rows[0];
        if (asInt(row.network) >= limits.ipMax) return "ip";
        if (asInt(row.hour) >= limits.hourMax || asInt(row.day) >= limits.dayMax) return "global";
        await client.query("INSERT INTO signin_attempts (ip_hash, at) VALUES ($1, $2)", [ipKey, now]);
        return "ok";
      }),
    async releaseSignInAttempt(ipKey, now) {
      const found = await sql.query<{ id: string }>(
        "SELECT id FROM signin_attempts WHERE ip_hash = $1 AND at = $2 ORDER BY id LIMIT 1",
        [ipKey, now],
      );
      // A cleanup that took the row in between leaves nothing to give back.
      if (found.rows[0]) await sql.query("DELETE FROM signin_attempts WHERE id = $1", [found.rows[0].id]);
    },
    async releaseLinkRequest(email) {
      await sql.query("DELETE FROM link_requests WHERE email_hash = $1", [linkRequestKey(email)]);
    },
    async deleteLoginToken(tokenHash) {
      await sql.query("DELETE FROM login_tokens WHERE token_hash = $1", [tokenHash]);
    },
    async saveLoginToken(accountId, tokenHash, expiresAt, consentVersion) {
      await sql.query(
        `INSERT INTO login_tokens (token_hash, account_id, expires_at, consent_version) VALUES ($1, $2, $3, $4)
         ON CONFLICT (token_hash) DO UPDATE SET account_id = $2, expires_at = $3, consent_version = $4`,
        [tokenHash, accountId, expiresAt, consentVersion ?? null],
      );
    },
    async consumeLoginToken(tokenHash, now) {
      // The token is deleted whether or not it is still good: a token works once. One statement, so
      // spending the token and recording its consent happen together or not at all.
      const result = await sql.query<{ id: string; email: string }>(
        `WITH used AS (
           DELETE FROM login_tokens WHERE token_hash = $1 RETURNING account_id, expires_at, consent_version
         ), consented AS (
           UPDATE accounts SET consent_version = used.consent_version, consented_at = $3::timestamptz
           FROM used
           WHERE accounts.id = used.account_id AND used.expires_at > $2 AND used.consent_version IS NOT NULL
           RETURNING accounts.id
         )
         SELECT a.id, a.email FROM used JOIN accounts a ON a.id = used.account_id
         WHERE used.expires_at > $2`,
        [tokenHash, now, new Date(now).toISOString()],
      );
      const row = result.rows[0];
      return row ? { id: row.id, email: row.email } : null;
    },
    async consentVersion(accountId) {
      const result = await sql.query<{ consent_version: string | null }>(
        "SELECT consent_version FROM accounts WHERE id = $1",
        [accountId],
      );
      return result.rows[0]?.consent_version ?? null;
    },
    async createSession(accountId, tokenHash, expiresAt) {
      await sql.query(
        `INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ($1, $2, $3)
         ON CONFLICT (token_hash) DO UPDATE SET account_id = $2, expires_at = $3`,
        [tokenHash, accountId, expiresAt],
      );
    },
    async accountForSession(tokenHash, now) {
      // Every request that is signed in comes through here, so it is one read. An expired
      // session is refused; the daily cleanup removes the row.
      const result = await sql.query<{ id: string; email: string }>(
        `SELECT a.id, a.email FROM sessions s JOIN accounts a ON a.id = s.account_id
         WHERE s.token_hash = $1 AND s.expires_at > $2`,
        [tokenHash, now],
      );
      const row = result.rows[0];
      return row ? { id: row.id, email: row.email } : null;
    },
    async deleteSession(tokenHash) {
      await sql.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
    },
    async getBackup(accountId) {
      const result = await sql.query<BackupRow>(
        "SELECT version, body_hash, body, updated_at FROM backups WHERE account_id = $1",
        [accountId],
      );
      const row = result.rows[0];
      return row ? backupOf(row) : null;
    },
    putBackup: (accountId, baseVersion, hash, body, now) =>
      sql.transaction(async (client): Promise<PutResult> => {
        // Every writer of `backups` holds the account lock, so the compare and the write
        // below cannot be split by another upload.
        const account = await lockAccount(client, accountId);
        if (!account) return { ok: false, noAccount: true };
        const current = await client.query<{ version: unknown; body_hash: string }>(
          "SELECT version, body_hash FROM backups WHERE account_id = $1",
          [accountId],
        );
        const row = current.rows[0];
        if (row && row.body_hash === hash) return { ok: true, version: asInt(row.version) };
        const currentVersion = row ? asInt(row.version) : 0;
        if (currentVersion !== baseVersion) {
          // The 4 MB body is read only here, where it is the answer.
          const stored = row
            ? await client.query<BackupRow>(
                "SELECT version, body_hash, body, updated_at FROM backups WHERE account_id = $1",
                [accountId],
              )
            : null;
          return { ok: false, version: currentVersion, backup: stored ? backupOf(stored.rows[0]) : null };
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
    deleteAccount: (accountId) =>
      sql.transaction(async (client) => {
        const account = await lockAccount(client, accountId);
        if (!account) return;
        // The cooldown row has no foreign key (it is keyed by a hash), so it goes by hand.
        await client.query("DELETE FROM link_requests WHERE email_hash = $1", [linkRequestKey(account.email)]);
        await client.query("DELETE FROM accounts WHERE id = $1", [accountId]);
      }),
    createInboxKey: (accountId, tokenHash, now) =>
      sql.transaction(async (client) => {
        const account = await lockAccount(client, accountId);
        if (!account) return false;
        await client.query(
          `INSERT INTO inbox_keys (account_id, token_hash, created_at) VALUES ($1, $2, $3)
           ON CONFLICT (account_id) DO UPDATE SET token_hash = $2, created_at = $3`,
          [accountId, tokenHash, now],
        );
        return true;
      }),
    async revokeInboxKey(accountId) {
      await sql.query("DELETE FROM inbox_keys WHERE account_id = $1", [accountId]);
    },
    async inboxKeyCreatedAt(accountId) {
      const result = await sql.query<{ created_at: unknown }>(
        `SELECT k.created_at FROM accounts a LEFT JOIN inbox_keys k ON k.account_id = a.id WHERE a.id = $1`,
        [accountId],
      );
      const row = result.rows[0];
      return row?.created_at == null ? null : asInt(row.created_at);
    },
    async accountForInboxKey(tokenHash) {
      const result = await sql.query<{ id: string; email: string }>(
        `SELECT a.id, a.email FROM inbox_keys k JOIN accounts a ON a.id = k.account_id WHERE k.token_hash = $1`,
        [tokenHash],
      );
      const row = result.rows[0];
      return row ? { id: row.id, email: row.email } : null;
    },
    async postInbox(accountId, items, now) {
      const result = await changeInbox(
        sql,
        accountId,
        now,
        { tombstoneIds: items.map((item) => item.id), rate: { now } },
        (data) => postInboxOn(data, accountId, items, now, newId),
      );
      return result ?? { ok: false, reason: "no-account" };
    },
    async listInbox(accountId, now): Promise<ListInboxResult> {
      // The common pull finds nothing overdue and is a read: no lock, no write. Only when an
      // item has run out does the sweep (which tombstones it and writes its notice) take the lock.
      const rows = await sql.query<InboxRows>(ITEMS_AND_NOTICES, [accountId]);
      const data = emptySlice({ id: accountId, email: "" });
      addItemsAndNotices(data, accountId, rows.rows);
      if (!data.inboxItems[accountId].some((row) => row.expiresAt <= now)) {
        return listInboxOn(data, accountId, now);
      }
      const swept = await changeInbox(sql, accountId, now, {}, (locked) => listInboxOn(locked, accountId, now));
      return swept ?? { items: [], expired: [] };
    },
    async ackInbox(accountId, acks, now, recorded = []) {
      const removed = await changeInbox(sql, accountId, now, {}, (data) =>
        ackInboxOn(data, accountId, acks, now, recorded),
      );
      return removed ?? 0;
    },
    async cleanupExpired(now): Promise<CleanupCounts> {
      // The budget covers the whole run, the set-based deletes included.
      const started = Date.now();
      // Set-based, one statement each. None of it rewrites an account's rows.
      const tokens = await count(sql, "DELETE FROM login_tokens WHERE expires_at <= $1", [now]);
      const sessions = await count(sql, "DELETE FROM sessions WHERE expires_at <= $1", [now]);
      const tombstones = await count(sql, "DELETE FROM inbox_tombstones WHERE created_at <= $1", [
        now - TOMBSTONE_TTL_MS,
      ]);
      const expiredNotices = await count(sql, "DELETE FROM inbox_expired WHERE created_at <= $1", [
        now - TOMBSTONE_TTL_MS,
      ]);
      await count(sql, "DELETE FROM inbox_rate WHERE at <= $1", [now - HOUR_MS]);
      const linkRequests = await count(sql, "DELETE FROM link_requests WHERE requested_at <= $1", [
        now - LINK_REQUEST_KEPT_MS,
      ]);
      await count(sql, "DELETE FROM signin_attempts WHERE at <= $1", [now - SIGN_IN_ATTEMPTS_KEPT_MS]);
      // Addresses that someone typed and whose owner never opened the link (no consent on record,
      // nothing hanging off the account). After the token and session deletes above, so ones that
      // just ran out no longer hold the account up. The cooldown row (keyed by a hash, no foreign
      // key) stays: it throttles the next stranger. One statement, so an account that gains a
      // consent, token or session while it runs is kept or deleted whole; the age keeps an
      // account whose token is not saved yet. NOT IN, not NOT EXISTS: pg-mem cannot run a
      // correlated subquery in a DELETE, and every account_id column is NOT NULL, so they agree.
      const accounts = await count(
        sql,
        `DELETE FROM accounts
         WHERE consent_version IS NULL
           AND created_at <= $1::timestamptz
           AND id NOT IN (SELECT account_id FROM login_tokens)
           AND id NOT IN (SELECT account_id FROM sessions)
           AND id NOT IN (SELECT account_id FROM backups)
           AND id NOT IN (SELECT account_id FROM inbox_keys)
           AND id NOT IN (SELECT account_id FROM inbox_items)
           AND id NOT IN (SELECT account_id FROM inbox_tombstones)
           AND id NOT IN (SELECT account_id FROM inbox_expired)`,
        [new Date(now - UNCONFIRMED_ACCOUNT_KEPT_MS).toISOString()],
      );

      // Overdue items are the one thing that needs the rules (a tombstone, a notice the phone
      // will be handed), so each account that has any is swept in its own short transaction,
      // under its lock, exactly as a pull would sweep it.
      const swept = new Set<string>();
      let inboxItems = 0;
      let failures = 0;
      let failure: unknown;
      batches: for (;;) {
        // Accounts already tried (swept or failed) are left out in SQL, so a run of failing
        // accounts cannot fill the batch and starve the rest.
        const done = [...swept];
        const due = await sql.query<{ account_id: string }>(
          `SELECT DISTINCT account_id FROM inbox_items WHERE expires_at <= $1
           ${done.length > 0 ? `AND account_id NOT IN (${placeholders(3, done.length)})` : ""}
           LIMIT $2`,
          [now, CLEANUP_BATCH, ...done],
        );
        const accounts = due.rows.map((row) => row.account_id);
        if (accounts.length === 0) break;
        for (const accountId of accounts) {
          if (Date.now() - started > CLEANUP_BUDGET_MS) break batches;
          swept.add(accountId);
          try {
            const expired = await changeInbox(sql, accountId, now, {}, (data) => {
              const pending = data.inboxItems[accountId]?.length ?? 0;
              sweep(data, accountId, now);
              return pending - (data.inboxItems[accountId]?.length ?? 0);
            });
            inboxItems += expired ?? 0;
          } catch (error) {
            // One account's failure must not leave the others unswept; the run still fails.
            failures += 1;
            failure ??= error;
          }
        }
      }
      if (failure) {
        console.error(`[naptap] cleanup: ${failures} account(s) could not be swept; ${inboxItems} items expired`);
        throw failure;
      }
      return { tokens, sessions, inboxItems, tombstones, linkRequests, expiredNotices, accounts };
    },
    async countOutcome(day, name, outcome) {
      // One statement, so overlapping requests add up instead of overwriting each other.
      await sql.query(
        `INSERT INTO outcome_counts (day, name, outcome, n) VALUES ($1, $2, $3, 1)
         ON CONFLICT (day, name, outcome) DO UPDATE SET n = outcome_counts.n + 1`,
        [day, name, outcome],
      );
    },
    async outcomeCounts(fromDay, toDay) {
      const result = await sql.query<{ day: string; name: string; outcome: string; n: unknown }>(
        `SELECT day, name, outcome, n FROM outcome_counts WHERE day >= $1 AND day <= $2
         ORDER BY day, name, outcome`,
        [fromDay, toDay],
      );
      return result.rows.map((row) => ({ day: row.day, name: row.name, outcome: row.outcome, count: asInt(row.n) }));
    },
    async dropOutcomeCounts(day) {
      await sql.query("DELETE FROM outcome_counts WHERE day < $1", [day]);
    },
  };
}
