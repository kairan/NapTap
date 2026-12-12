import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";

// Static checks on migrations/*.sql. Review found each of these by hand on the Postgres store
// (#73): a table that outlives its account, a cascade that scans a table, an address kept in
// plaintext. pg-mem hides the first two, so the SQL text is what gets checked.

const DIR = join(process.cwd(), "migrations");

// Tables with no account_id on purpose, and why.
const NOT_ACCOUNT_OWNED: Record<string, string> = {
  accounts: "the root",
  link_requests: "sign-in cooldown for an address that may never become an account; keyed by a hash",
  signin_attempts: "send limits are counted per network (a hash of it), before any account is known",
  signin_gate: "the lock row for signin_attempts; it holds no data",
  signin_verify_attempts: "code verification limits are counted per network (a hash of it), before any account is known",
  signin_verify_gate: "the lock row for signin_verify_attempts; it holds no data",
  outcome_counts: "per-day counts of route outcomes for the operator's report; they name no one",
  reminder_devices: "reminders need no account (ADR 0012); a device is keyed by the hash of its own secret",
  reminder_notifications: "a device's list; it goes with its device (device_id cascades)",
  reminder_device_starts: "the per-network limit on new reminder devices, counted before any device exists; keyed by a hash",
};

interface Table {
  name: string;
  columns: { name: string; line: string }[];
  /** Column lists that start an index, primary key or unique constraint. */
  indexed: string[][];
}

const CONSTRAINT = /^(?:CONSTRAINT|PRIMARY KEY|UNIQUE|FOREIGN KEY|CHECK)\b/i;

function parseTables(sql: string): Table[] {
  const tables: Table[] = [];
  for (const match of sql.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/gi)) {
    const table: Table = { name: match[1], columns: [], indexed: [] };
    for (const raw of match[2].split("\n")) {
      const line = raw.replace(/--.*$/, "").trim();
      if (!line) continue;
      const constraint = line.match(/^(?:PRIMARY KEY|UNIQUE) \(([^)]*)\)/i);
      if (constraint) {
        table.indexed.push(constraint[1].split(",").map((c) => c.trim()));
        continue;
      }
      if (CONSTRAINT.test(line)) continue;
      const column = line.match(/^(\w+)\s+[A-Za-z]/);
      // A line that is neither a column nor a constraint would hide a column from every check.
      assert.ok(column, `${table.name}: cannot read this line, teach parseTables about it: ${line}`);
      table.columns.push({ name: column[1], line });
      if (/PRIMARY KEY|UNIQUE/i.test(line)) table.indexed.push([column[1]]);
    }
    tables.push(table);
  }
  for (const match of sql.matchAll(/ALTER TABLE (\w+)\s+ADD (?:COLUMN )?(?:IF NOT EXISTS )?(\w+)\s+([^;]*);/gi)) {
    const table = tables.find((t) => t.name === match[1]);
    assert.ok(table, `ALTER TABLE ${match[1]}: no CREATE TABLE before it`);
    table.columns.push({ name: match[2], line: `${match[2]} ${match[3]}` });
  }
  for (const match of sql.matchAll(/CREATE (?:UNIQUE )?INDEX \w+ ON (\w+) \(([^)]*)\)/gi)) {
    const table = tables.find((t) => t.name === match[1]);
    table?.indexed.push(match[2].split(",").map((c) => c.trim().split(" ")[0]));
  }
  return tables;
}

// All the files as one script, in order: a later migration alters a table an earlier one created.
const tables = parseTables(
  readdirSync(DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => readFileSync(join(DIR, file), "utf8"))
    .join("\n"),
);

test("the migrations define tables", () => {
  assert.ok(tables.length > 0);
});

test("every table belongs to an account or says why not", () => {
  for (const table of tables) {
    if (table.name in NOT_ACCOUNT_OWNED) continue;
    assert.ok(
      table.columns.some((c) => c.name === "account_id"),
      `${table.name} has no account_id: add one, or list the table in NOT_ACCOUNT_OWNED with the reason`,
    );
  }
});

test("account_id cascades from accounts, so deleting an account leaves no row behind", () => {
  for (const table of tables) {
    for (const column of table.columns.filter((c) => c.name === "account_id")) {
      assert.match(
        column.line,
        /REFERENCES accounts \(id\) ON DELETE CASCADE/i,
        `${table.name}.account_id must be REFERENCES accounts (id) ON DELETE CASCADE`,
      );
    }
  }
});

test("account_id leads an index, so the cascade does not scan the table", () => {
  for (const table of tables) {
    if (!table.columns.some((c) => c.name === "account_id")) continue;
    assert.ok(
      table.indexed.some((columns) => columns[0] === "account_id"),
      `${table.name}: add an index that starts with account_id`,
    );
  }
});

test("only accounts keeps an email address", () => {
  for (const table of tables) {
    if (table.name === "accounts") continue;
    assert.deepEqual(
      table.columns.filter((c) => /email/.test(c.name) && !/hash/.test(c.name)).map((c) => c.name),
      [],
      `${table.name} keeps a plaintext address: store a hash`,
    );
  }
});

test("the parser reads lowercase types and ALTER TABLE", () => {
  const [table] = parseTables(
    [
      "create table link_requests (",
      "  email_hash text primary key,",
      "  email text not null",
      ");",
      "ALTER TABLE link_requests ADD COLUMN contact_email TEXT;",
    ].join("\n"),
  );
  assert.deepEqual(
    table.columns.map((c) => c.name),
    ["email_hash", "email", "contact_email"],
  );
  assert.deepEqual(table.indexed, [["email_hash"]]);
});

test("the parser refuses a line it cannot read", () => {
  assert.throws(() => parseTables("CREATE TABLE t (\n  (id TEXT)\n);"), /cannot read this line/);
});
