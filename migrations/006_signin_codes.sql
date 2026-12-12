-- Sign-in uses a 6-digit code instead of a magic link so installed web apps (especially on iOS,
-- where links from mail open Safari with separate cookies) sign in directly inside NapTap.
-- login_tokens.token_hash holds the hash of the code bound to the account; wrong guesses count up
-- on the row, and hitting the cap locks code sign-in for 5 minutes and resets the counter.
ALTER TABLE login_tokens ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;

-- Per-account lockout state kept outside `accounts` so wrong guesses never take a row lock on
-- `accounts` or wait on inbox/backup transactions.
CREATE TABLE signin_code_locks (
  account_id TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  locked_until BIGINT NOT NULL
);

-- Per-network cap on code verification attempts, preventing one network from hammering verify
-- across accounts or holding unbounded row locks.
CREATE TABLE signin_verify_attempts (
  id BIGSERIAL PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  at BIGINT NOT NULL
);

CREATE TABLE signin_verify_gate (
  id SMALLINT PRIMARY KEY
);

CREATE INDEX signin_verify_attempts_ip ON signin_verify_attempts (ip_hash, at);
CREATE INDEX signin_verify_attempts_at ON signin_verify_attempts (at);
