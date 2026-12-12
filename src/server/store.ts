import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { sha256Hex } from "../backup/snapshot.ts";
import { hashSignInCode } from "./tokens.ts";
import { HOUR_MS } from "../inbox/limits.ts";
import {
  cleanupInboxData,
  createInboxStore,
  emptyInboxData,
  removeInboxData,
  type InboxData,
  type InboxStore,
} from "../inbox/server/inbox-store.ts";
import {
  createReminderStore,
  emptyReminderData,
  type ReminderData,
  type ReminderStore,
} from "../reminders/server/reminder-store.ts";

export type Account = { id: string; email: string };
export type SessionToCreate = { tokenHash: string; expiresAt: number };
export type CodeConsumeResult = { kind: "ok"; account: Account } | { kind: "invalid" } | { kind: "locked" };

/**
 * What the sign-in cooldown is keyed by: the SHA-256 of the lowercased address. An equality check
 * is all the cooldown needs, so no store keeps the address itself for it.
 */
export function codeRequestKey(email: string): string {
  return sha256Hex(email.trim().toLowerCase());
}

/**
 * What the per-network sign-in limit is keyed by: the SHA-256 of the network bucket (see
 * client-ip.ts). The store never holds an address. The hash is unsalted and an IPv4 address is a
 * small space, so it is only as private as the short time it is kept (a day old is removed by the next attempt or the daily cleanup, so up to two days).
 */
export function signInIpKey(bucket: string): string {
  return sha256Hex(`ip:${bucket}`);
}

export type SignInLimits = { ipWindowMs: number; ipMax: number; hourMax: number; dayMax: number };
export type SignInVerifyLimits = { ipWindowMs: number; ipMax: number };
/** Which limit stopped an attempt. The screen says the same for both; the log does not. */
export type SignInVerdict = "ok" | "ip" | "global";

/** How long a sign-in attempt is kept: the longest window anyone counts over (the daily cap). */
export const SIGN_IN_ATTEMPTS_KEPT_MS = 24 * HOUR_MS;

/** How long a code verification attempt is kept: the per-network sliding window. */
export const SIGN_IN_VERIFY_ATTEMPTS_KEPT_MS = HOUR_MS;

/** How long a cooldown row is kept. The cooldown itself (30 s) is far shorter. */
export const CODE_REQUEST_KEPT_MS = HOUR_MS;

/**
 * How old an account that was never confirmed must be before the cleanup may remove it. A sign-in
 * code is asked for by anyone who types an address, and the account is made at that moment, so
 * the owner of the address may never have seen it. The wait covers the moment between making the
 * account and saving its code. The longest an address lives is this plus the interval of the job
 * that removes it: an hour plus a day (the daily cron) when every run succeeds. A run that fails
 * before it reaches this delete leaves the account for the next day's, and a code requested within
 * its 15 minutes before a run holds the account to the following run. The ADR and
 * docs/operations/cloud-backup.md say the same; src/guards/retention.test.ts pins the figure.
 */
export const UNCONFIRMED_ACCOUNT_KEPT_MS = HOUR_MS;

export type Backup = {
  version: number;
  bodyHash: string;
  body: string;
  updatedAt: string;
};

export type PutResult =
  | { ok: true; version: number }
  | { ok: false; version: number; backup: Backup | null }
  // The account was deleted while the upload was in flight: nothing is stored.
  | { ok: false; noAccount: true };

// Everything the server remembers. Tokens and sessions are stored as hashes only.
// A real database vendor (ADR 0001, open questions) implements this same interface.
export interface ServerStore extends InboxStore, ReminderStore {
  accountForEmail(email: string): Promise<Account>;
  /**
   * True, and recorded, when the email has not asked for a code in the last `windowMs`. One
   * atomic step: of any number of overlapping calls for one address, exactly one is true.
   */
  claimCodeRequest(email: string, now: number, windowMs: number): Promise<boolean>;
  /**
   * Counts one sign-in email attempt against the limits, and records it unless one is hit. Of any
   * number of overlapping calls, no more than the limits allow come back "ok". `ipKey` is
   * `signInIpKey` of the caller's network; a refused attempt leaves nothing behind.
   */
  claimSignInAttempt(ipKey: string, now: number, limits: SignInLimits): Promise<SignInVerdict>;
  /**
   * Counts one sign-in code verification attempt against the per-network limit. Returns false once
   * the network has reached `limits.ipMax` inside `limits.ipWindowMs`.
   */
  claimVerifyAttempt(ipKey: string, now: number, limits: SignInVerifyLimits): Promise<boolean>;
  /**
   * Gives back the slot an "ok" attempt took (`ipKey` and `now` as it was claimed), because no
   * email went out. Frees one slot even if several attempts share the stamp.
   */
  releaseSignInAttempt(ipKey: string, now: number): Promise<void>;
  /** Forgets the claim, so the address can ask again at once (the code could not be sent). */
  releaseCodeRequest(email: string): Promise<void>;
  /**
   * `tokenHash` is the hash of the 6-digit sign-in code bound to `accountId`. `consentVersion` is
   * the privacy note the parent agreed to when asking for this code, written to the account only
   * when the code is used.
   */
  saveSignInCode(accountId: string, tokenHash: string, expiresAt: number, consentVersion?: string): Promise<void>;
  /** Drops a code that was never sent, so it cannot be used for the rest of its 15 minutes. */
  deleteSignInCode(tokenHash: string): Promise<void>;
  /**
   * Drops every older sign-in code for `accountId` except `keepTokenHash`. Called after a new code
   * email succeeds so only the newest code stays valid while a failed send keeps the previous code.
   */
  deleteOtherSignInCodes(accountId: string, keepTokenHash: string): Promise<void>;
  /**
   * Single use for the 6-digit sign-in code. A matching live code spends the row, records the
   * consent version on the account, clears any lock, and inserts `session` in the same transaction
   * so a database failure never spends a code without creating the session. A wrong code counts up
   * on the account's live code(s) and, once `maxAttempts` is reached, locks code sign-in for
   * `lockoutMs` and resets the counter so another round of attempts is allowed once the lock expires.
   */
  consumeLoginCode(
    email: string,
    code: string,
    now: number,
    maxAttempts: number,
    lockoutMs: number,
    session: SessionToCreate,
  ): Promise<CodeConsumeResult>;
  /** True while an account is inside its lockout window after too many wrong sign-in codes. */
  isLoginCodeLocked(email: string, now: number): Promise<boolean>;
  /** The privacy note version the account agreed to, or null when it never did. */
  consentVersion(accountId: string): Promise<string | null>;
  createSession(accountId: string, tokenHash: string, expiresAt: number): Promise<void>;
  accountForSession(tokenHash: string, now: number): Promise<Account | null>;
  deleteSession(tokenHash: string): Promise<void>;
  getBackup(accountId: string): Promise<Backup | null>;
  /**
   * Compare-and-set. No backup counts as version 0. Stores when the current version is
   * `baseVersion`; a repeat of the stored body (same hash) succeeds without a change.
   */
  putBackup(
    accountId: string,
    baseVersion: number,
    hash: string,
    body: string,
    now: number,
  ): Promise<PutResult>;
  /** Deletes the account and everything about it, the sign-in cooldown row included. */
  deleteAccount(accountId: string): Promise<void>;
  /**
   * The global pass. It drops expired sign-in codes, sessions, expired code locks, old cooldown
   * rows, old rate stamps, sign-in attempts past a day, verify attempts past an hour, and
   * tombstones and expiry notices past 30 days, and it tombstones overdue inbox items (so a late
   * retry cannot revive them) while keeping their expiry notice for the phone to ack. Inbox rows
   * are also swept on access, for the account being used.
   * It also removes an account that was never confirmed (no consent on record, so its sign-in code
   * was never used) once it is an hour old and holds no live code, session, copy or inbox row:
   * "no consent, no account" (an address someone else typed is not kept for good).
   */
  cleanupExpired(now: number): Promise<CleanupCounts>;
  /** Adds one to the count of `outcome` for route `name` on `day` (a UTC `YYYY-MM-DD`). */
  countOutcome(day: string, name: string, outcome: string): Promise<void>;
  /** The counts from `fromDay` to `toDay`, both included, ordered by day, name and outcome. */
  outcomeCounts(fromDay: string, toDay: string): Promise<OutcomeCount[]>;
  /** Drops the counts of every day before `day`. */
  dropOutcomeCounts(day: string): Promise<void>;
}

export type OutcomeCount = { day: string; name: string; outcome: string; count: number };

function byDayNameOutcome(a: OutcomeCount, b: OutcomeCount): number {
  return a.day.localeCompare(b.day) || a.name.localeCompare(b.name) || a.outcome.localeCompare(b.outcome);
}

export type CleanupCounts = {
  tokens: number;
  sessions: number;
  inboxItems: number;
  tombstones: number;
  linkRequests: number;
  /** Expiry notices dropped for being older than the tombstone TTL (Postgres only). */
  expiredNotices: number;
  /** Accounts removed because their sign-in code was never used. */
  accounts: number;
};

type Expiring = { accountId: string; expiresAt: number };
type LoginToken = Expiring & { consentVersion?: string; attempts?: number };

export type StoreData = InboxData & ReminderData & {
  accounts: Record<
    string,
    {
      id: string;
      email: string;
      createdAt: string;
      consentVersion?: string;
      consentedAt?: string;
    }
  >;
  tokens: Record<string, LoginToken>;
  codeLocks: Record<string, number>;
  sessions: Record<string, Expiring>;
  backups: Record<string, Backup>;
  linkRequests: Record<string, number>;
  signInAttempts: { ip: string; at: number }[];
  signInVerifyAttempts: { ip: string; at: number }[];
  outcomeCounts: OutcomeCount[];
};

export type Persistence = {
  load(): StoreData;
  save(data: StoreData): void;
};

export function emptyStoreData(): StoreData {
  return {
    accounts: {},
    tokens: {},
    codeLocks: {},
    sessions: {},
    backups: {},
    linkRequests: {},
    signInAttempts: [],
    signInVerifyAttempts: [],
    outcomeCounts: [],
    ...emptyInboxData(),
    ...emptyReminderData(),
  };
}

export function memoryPersistence(): Persistence {
  let data = emptyStoreData();
  return {
    load: () => data,
    save: (next) => {
      data = next;
    },
  };
}

export function filePersistence(path: string): Persistence {
  return {
    load() {
      let text: string;
      try {
        text = readFileSync(path, "utf8");
      } catch (error) {
        // Only a missing file is an empty store. Any other failure must not look like one,
        // or the next write would replace a good file with nothing.
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyStoreData();
        throw error;
      }
      return { ...emptyStoreData(), ...(JSON.parse(text) as StoreData) };
    },
    save(data) {
      mkdirSync(dirname(path), { recursive: true });
      const temporary = `${path}.tmp`;
      writeFileSync(temporary, JSON.stringify(data));
      renameSync(temporary, path);
    },
  };
}

export function createStore(
  persistence: Persistence,
  newId: () => string = () => crypto.randomUUID(),
): ServerStore {
  // One operation at a time, so a compare-and-set cannot interleave with another.
  let queue: Promise<unknown> = Promise.resolve();

  function run<T>(operation: (data: StoreData) => T): Promise<T> {
    const result = queue.then(() => {
      const data = persistence.load();
      const value = operation(data);
      persistence.save(data);
      return value;
    });
    queue = result.catch(() => undefined);
    return result;
  }

  const accountOf = (data: StoreData, id: string): Account | null => {
    const account = data.accounts[id];
    return account ? { id: account.id, email: account.email } : null;
  };

  return {
    ...createInboxStore(run, () => newId()),
    ...createReminderStore(run),
    accountForEmail: (email) =>
      run((data) => {
        const found = Object.values(data.accounts).find((account) => account.email === email);
        if (found) return { id: found.id, email: found.email };
        const id = newId();
        data.accounts[id] = { id, email, createdAt: new Date().toISOString() };
        return { id, email };
      }),
    claimCodeRequest: (email, now, windowMs) =>
      run((data) => {
        const key = codeRequestKey(email);
        for (const [address, at] of Object.entries(data.linkRequests)) {
          if (now - at >= windowMs) delete data.linkRequests[address];
        }
        const last = data.linkRequests[key];
        if (last !== undefined && now - last < windowMs) return false;
        data.linkRequests[key] = now;
        return true;
      }),
    releaseSignInAttempt: (ipKey, now) =>
      run((data) => {
        const index = data.signInAttempts.findIndex((attempt) => attempt.ip === ipKey && attempt.at === now);
        if (index >= 0) data.signInAttempts.splice(index, 1);
      }),
    releaseCodeRequest: (email) =>
      run((data) => {
        delete data.linkRequests[codeRequestKey(email)];
      }),
    claimSignInAttempt: (ipKey, now, limits) =>
      run((data) => {
        data.signInAttempts = data.signInAttempts.filter((attempt) => now - attempt.at < SIGN_IN_ATTEMPTS_KEPT_MS);
        const attempts = data.signInAttempts;
        const ipCount = attempts.filter((attempt) => attempt.ip === ipKey && now - attempt.at < limits.ipWindowMs);
        if (ipCount.length >= limits.ipMax) return "ip";
        if (attempts.filter((attempt) => now - attempt.at < HOUR_MS).length >= limits.hourMax) return "global";
        if (attempts.length >= limits.dayMax) return "global";
        attempts.push({ ip: ipKey, at: now });
        return "ok";
      }),
    claimVerifyAttempt: (ipKey, now, limits) =>
      run((data) => {
        data.signInVerifyAttempts = data.signInVerifyAttempts.filter(
          (attempt) => now - attempt.at < limits.ipWindowMs,
        );
        const ipCount = data.signInVerifyAttempts.filter((attempt) => attempt.ip === ipKey).length;
        if (ipCount >= limits.ipMax) return false;
        data.signInVerifyAttempts.push({ ip: ipKey, at: now });
        return true;
      }),
    deleteSignInCode: (tokenHash) =>
      run((data) => {
        delete data.tokens[tokenHash];
      }),
    deleteOtherSignInCodes: (accountId, keepTokenHash) =>
      run((data) => {
        for (const [hash, row] of Object.entries(data.tokens)) {
          if (row.accountId === accountId && hash !== keepTokenHash) delete data.tokens[hash];
        }
      }),
    saveSignInCode: (accountId, tokenHash, expiresAt, consentVersion) =>
      run((data) => {
        data.tokens[tokenHash] = {
          accountId,
          expiresAt,
          attempts: 0,
          ...(consentVersion ? { consentVersion } : {}),
        };
      }),
    consumeLoginCode: (email, code, now, maxAttempts, lockoutMs, session) =>
      run((data): CodeConsumeResult => {
        const account = Object.values(data.accounts).find((row) => row.email === email);
        if (!account) return { kind: "invalid" };
        const lockedUntil = data.codeLocks[account.id];
        if (lockedUntil !== undefined && lockedUntil > now) return { kind: "locked" };
        const codeHash = hashSignInCode(account.id, code);
        const token = data.tokens[codeHash];
        if (
          token &&
          token.accountId === account.id &&
          token.expiresAt > now &&
          (token.attempts ?? 0) < maxAttempts
        ) {
          delete data.tokens[codeHash];
          delete data.codeLocks[account.id];
          if (token.consentVersion) {
            account.consentVersion = token.consentVersion;
            account.consentedAt = new Date(now).toISOString();
          }
          data.sessions[session.tokenHash] = { accountId: account.id, expiresAt: session.expiresAt };
          const resolved = accountOf(data, account.id);
          return resolved ? { kind: "ok", account: resolved } : { kind: "invalid" };
        }
        let locked = false;
        for (const row of Object.values(data.tokens)) {
          if (row.accountId !== account.id || row.expiresAt <= now) continue;
          const attempts = (row.attempts ?? 0) + 1;
          row.attempts = attempts;
          if (attempts >= maxAttempts) locked = true;
        }
        if (locked) {
          for (const row of Object.values(data.tokens)) {
            if (row.accountId === account.id && row.expiresAt > now) row.attempts = 0;
          }
          data.codeLocks[account.id] = now + lockoutMs;
          return { kind: "locked" };
        }
        return { kind: "invalid" };
      }),
    isLoginCodeLocked: (email, now) =>
      run((data) => {
        const account = Object.values(data.accounts).find((row) => row.email === email);
        if (!account) return false;
        const lockedUntil = data.codeLocks[account.id];
        return lockedUntil !== undefined && lockedUntil > now;
      }),
    consentVersion: (accountId) => run((data) => data.accounts[accountId]?.consentVersion ?? null),
    createSession: (accountId, tokenHash, expiresAt) =>
      run((data) => {
        data.sessions[tokenHash] = { accountId, expiresAt };
      }),
    accountForSession: (tokenHash, now) =>
      run((data) => {
        const session = data.sessions[tokenHash];
        if (!session) return null;
        if (session.expiresAt <= now) {
          delete data.sessions[tokenHash];
          return null;
        }
        return accountOf(data, session.accountId);
      }),
    deleteSession: (tokenHash) =>
      run((data) => {
        delete data.sessions[tokenHash];
      }),
    getBackup: (accountId) => run((data) => data.backups[accountId] ?? null),
    putBackup: (accountId, baseVersion, hash, body, now) =>
      run((data): PutResult => {
        if (!data.accounts[accountId]) return { ok: false, noAccount: true };
        const current = data.backups[accountId] ?? null;
        if (current && current.bodyHash === hash) return { ok: true, version: current.version };
        const currentVersion = current?.version ?? 0;
        if (currentVersion !== baseVersion) {
          return { ok: false, version: currentVersion, backup: current };
        }
        const version = currentVersion + 1;
        data.backups[accountId] = {
          version,
          bodyHash: hash,
          body,
          updatedAt: new Date(now).toISOString(),
        };
        return { ok: true, version };
      }),
    deleteAccount: (accountId) =>
      run((data) => {
        const email = data.accounts[accountId]?.email;
        if (email !== undefined) delete data.linkRequests[codeRequestKey(email)];
        delete data.accounts[accountId];
        delete data.codeLocks[accountId];
        delete data.backups[accountId];
        removeInboxData(data, accountId);
        for (const table of [data.tokens, data.sessions]) {
          for (const [key, value] of Object.entries(table)) {
            if (value.accountId === accountId) delete table[key];
          }
        }
      }),
    cleanupExpired: (now) =>
      run((data) => {
        let tokens = 0;
        let sessions = 0;
        for (const [hash, token] of Object.entries(data.tokens)) {
          if (token.expiresAt <= now) {
            delete data.tokens[hash];
            tokens += 1;
          }
        }
        for (const [hash, session] of Object.entries(data.sessions)) {
          if (session.expiresAt <= now) {
            delete data.sessions[hash];
            sessions += 1;
          }
        }
        for (const [accountId, lockedUntil] of Object.entries(data.codeLocks)) {
          if (lockedUntil <= now) delete data.codeLocks[accountId];
        }
        let linkRequests = 0;
        for (const [key, at] of Object.entries(data.linkRequests)) {
          if (now - at >= CODE_REQUEST_KEPT_MS) {
            delete data.linkRequests[key];
            linkRequests += 1;
          }
        }
        data.signInAttempts = data.signInAttempts.filter((attempt) => now - attempt.at < SIGN_IN_ATTEMPTS_KEPT_MS);
        data.signInVerifyAttempts = data.signInVerifyAttempts.filter(
          (attempt) => now - attempt.at < SIGN_IN_VERIFY_ATTEMPTS_KEPT_MS,
        );
        const inbox = cleanupInboxData(data, now);
        // After the sweeps above, so a token or session that just ran out no longer holds one up.
        // The cooldown row stays: it is keyed by a hash and throttles the next stranger.
        let accounts = 0;
        const inUse = (id: string) =>
          Object.values(data.tokens).some((row) => row.accountId === id) ||
          Object.values(data.sessions).some((row) => row.accountId === id) ||
          id in data.backups ||
          id in data.inboxKeys ||
          (data.inboxItems[id]?.length ?? 0) > 0 ||
          Object.keys(data.inboxTombstones[id] ?? {}).length > 0 ||
          (data.inboxExpired[id]?.length ?? 0) > 0;
        for (const account of Object.values(data.accounts)) {
          if (account.consentVersion) continue;
          // An account with no readable age is as old as can be.
          const made = Date.parse(account.createdAt);
          if (now - made < UNCONFIRMED_ACCOUNT_KEPT_MS) continue;
          if (inUse(account.id)) continue;
          delete data.accounts[account.id];
          accounts += 1;
        }
        return { tokens, sessions, ...inbox, linkRequests, expiredNotices: 0, accounts };
      }),
    countOutcome: (day, name, outcome) =>
      run((data) => {
        const row = data.outcomeCounts.find((r) => r.day === day && r.name === name && r.outcome === outcome);
        if (row) row.count += 1;
        else data.outcomeCounts.push({ day, name, outcome, count: 1 });
      }),
    outcomeCounts: (fromDay, toDay) =>
      run((data) =>
        data.outcomeCounts
          .filter((row) => row.day >= fromDay && row.day <= toDay)
          .map((row) => ({ ...row }))
          .sort(byDayNameOutcome),
      ),
    dropOutcomeCounts: (day) =>
      run((data) => {
        data.outcomeCounts = data.outcomeCounts.filter((row) => row.day >= day);
      }),
  };
}
