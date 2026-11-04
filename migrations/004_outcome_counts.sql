-- How often each server route ended in each outcome, per UTC day (ADR 0006): the daily cron reads
-- yesterday's to email the operator about failures. A row is a route name, an outcome word or HTTP
-- status, and a count. Nothing in it names an account, an address or a network. The cron drops days
-- past the kept window.
CREATE TABLE outcome_counts (
  day TEXT NOT NULL,
  name TEXT NOT NULL,
  outcome TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, name, outcome)
);
