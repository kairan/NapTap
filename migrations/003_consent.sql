-- Consent to the privacy note (ADR 0001): which version, and when. The sign-in link carries the
-- version the parent agreed to, and it is written to the account only when that link is used, so
-- someone typing another person's address records nothing for them.
ALTER TABLE login_tokens ADD COLUMN consent_version text;
ALTER TABLE accounts ADD COLUMN consent_version text;
ALTER TABLE accounts ADD COLUMN consented_at timestamptz;
