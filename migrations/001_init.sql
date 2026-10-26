-- NapTap cloud copy and assistant inbox (ADR 0001, ADR 0002).
-- One snapshot per account; tokens and sessions are hashes only; the phone is the only writer.

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE login_tokens (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL
);

CREATE TABLE backups (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  version BIGINT NOT NULL,
  body_hash TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

-- The sign-in cooldown: when an address last asked for a link. It is keyed by the SHA-256 of the
-- lowercased address, which is all an equality check needs, so no email is kept here. A row ends
-- with its account (deleteAccount) or, for one that never got that far, with the daily cleanup.
CREATE TABLE link_requests (
  email_hash TEXT PRIMARY KEY,
  requested_at BIGINT NOT NULL
);

CREATE TABLE inbox_keys (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at BIGINT NOT NULL
);

CREATE TABLE inbox_items (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  -- The entry as the canonical JSON text the hash covers. Never queried in SQL, and text keeps
  -- the database from reading, reordering or refusing what the parser already accepted.
  entry TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  heard TEXT,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  -- Arrival order: the order the phone is handed the items in.
  seq BIGSERIAL,
  PRIMARY KEY (account_id, id)
);

CREATE TABLE inbox_tombstones (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('applied', 'skipped', 'discarded', 'expired')),
  created_at BIGINT NOT NULL,
  PRIMARY KEY (account_id, id)
);

-- Expiry notices, kept until the phone acks them (ADR 0002, section 7) and no longer than the
-- tombstone TTL: `created_at` is when the item expired, and the daily cleanup drops older rows.
CREATE TABLE inbox_expired (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  heard TEXT,
  created_at BIGINT NOT NULL,
  seq BIGSERIAL,
  PRIMARY KEY (account_id, id)
);

CREATE TABLE inbox_rate (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('post', 'item')),
  at BIGINT NOT NULL
);

-- The expiry indexes serve the cleanup, which finds what is overdue without reading every row.
CREATE INDEX login_tokens_expires_at ON login_tokens (expires_at);
CREATE INDEX sessions_expires_at ON sessions (expires_at);
-- The foreign keys' child columns: ON DELETE CASCADE (deleteAccount) looks rows up by them.
CREATE INDEX login_tokens_account ON login_tokens (account_id);
CREATE INDEX sessions_account ON sessions (account_id);
CREATE INDEX inbox_items_expires_at ON inbox_items (expires_at);
CREATE INDEX inbox_items_account_seq ON inbox_items (account_id, seq);
CREATE INDEX inbox_tombstones_created_at ON inbox_tombstones (created_at);
CREATE INDEX inbox_expired_account_seq ON inbox_expired (account_id, seq);
CREATE INDEX inbox_expired_created_at ON inbox_expired (created_at);
CREATE INDEX inbox_rate_account ON inbox_rate (account_id, kind, at);
CREATE INDEX inbox_rate_at ON inbox_rate (at);
CREATE INDEX link_requests_requested_at ON link_requests (requested_at);
