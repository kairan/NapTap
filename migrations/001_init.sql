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

-- Sign-in cooldown is per email, not per account, so it survives delete-and-sign-up.
CREATE TABLE link_requests (
  email TEXT PRIMARY KEY,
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
  entry JSONB NOT NULL,
  entry_hash TEXT NOT NULL,
  heard TEXT,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  seq INTEGER NOT NULL,
  PRIMARY KEY (account_id, id)
);

CREATE TABLE inbox_tombstones (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (account_id, id)
);

CREATE TABLE inbox_expired (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  heard TEXT,
  seq INTEGER NOT NULL,
  PRIMARY KEY (account_id, id)
);

CREATE TABLE inbox_rate (
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('post', 'item')),
  at BIGINT NOT NULL
);

CREATE INDEX login_tokens_expires_at ON login_tokens (expires_at);
CREATE INDEX sessions_expires_at ON sessions (expires_at);
CREATE INDEX inbox_items_expires_at ON inbox_items (expires_at);
CREATE INDEX inbox_items_account_seq ON inbox_items (account_id, seq);
CREATE INDEX inbox_tombstones_created_at ON inbox_tombstones (created_at);
CREATE INDEX inbox_expired_account_seq ON inbox_expired (account_id, seq);
CREATE INDEX inbox_rate_account ON inbox_rate (account_id, kind, at);
