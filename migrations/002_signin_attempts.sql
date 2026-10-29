-- Sign-in send limits (issue #77): one row per sign-in email the endpoint agreed to start, so
-- the per-network and app-wide caps can count them over a sliding window. `ip_hash` is the
-- SHA-256 of the caller's network (client-ip.ts), never the address. Refused attempts are not
-- recorded, so the table never holds more than the daily cap; the daily cleanup drops rows past
-- a day.
CREATE TABLE signin_attempts (
  -- Lets one attempt be given back (no email went out) when several share a stamp.
  id BIGSERIAL PRIMARY KEY,
  ip_hash TEXT NOT NULL,
  at BIGINT NOT NULL
);

-- The lock row: an attempt takes it (FOR UPDATE) to count and insert as one step. It holds no
-- data and is created on first use, so a table that was emptied cannot lose it.
CREATE TABLE signin_gate (
  id SMALLINT PRIMARY KEY
);

CREATE INDEX signin_attempts_ip ON signin_attempts (ip_hash, at);
CREATE INDEX signin_attempts_at ON signin_attempts (at);
