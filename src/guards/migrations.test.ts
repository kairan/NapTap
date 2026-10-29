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
};

interface Table {
  name: string;
  columns: { name: string; line: string }[];
  /** Column lists that start an index, primary key or unique constraint. */
  indexed: string[][];
}

function parseTables(sql: string): Table[] {
  const tables: Table[] = [];
  for (const match of sql.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\n\);/g)) {
    const table: Table = { name: match[1], columns: [], indexed: [] };
    for (const raw of match[2].split("\n")) {
      const line = raw.replace(/--.*$/, "").trim();
      if (!line) continue;
      const constraint = line.match(/^(?:PRIMARY KEY|UNIQUE) \(([^)]*)\)/);
      if (constraint) {
        table.indexed.push(constraint[1].split(",").map((c) => c.trim()));
        continue;
      }
      const column = line.match(/^(\w+) [A-Z]/);
      if (!column) continue;
      table.columns.push({ name: column[1], line });
      if (/PRIMARY KEY|UNIQUE/.test(line)) table.indexed.push([column[1]]);
    }
    tables.push(table);
  }
  for (const match of sql.matchAll(/CREATE (?:UNIQUE )?INDEX \w+ ON (\w+) \(([^)]*)\)/g)) {
    const table = tables.find((t) => t.name === match[1]);
    table?.indexed.push(match[2].split(",").map((c) => c.trim().split(" ")[0]));
  }
  return tables;
}

const tables = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .flatMap((file) => parseTables(readFileSync(join(DIR, file), "utf8")));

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
        /REFERENCES accounts \(id\) ON DELETE CASCADE/,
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
