import assert from "node:assert/strict";
import { test } from "vitest";
import { isStoredNote } from "@/naptap/domain/log/shared.ts";
import { isStorableAmount } from "@/naptap/domain/amount.ts";
import { parseAmount, parseNote } from "./typed-text.ts";

test("parseNote trims what the parent typed into a note the log stores", () => {
  assert.equal(parseNote("  dormiu no carro \n"), "dormiu no carro");
  assert.equal(parseNote("   "), "");
  assert.equal(parseNote("linha 1\nlinha 2"), "linha 1\nlinha 2");
  for (const typed of [" a ", "\tb\n", "x".repeat(3000), ` ${"x".repeat(2999)}`]) {
    assert.ok(isStoredNote(parseNote(typed)), JSON.stringify(typed));
  }
});

test("parseAmount reads a dot or a comma", () => {
  assert.equal(parseAmount("0.5"), 0.5);
  assert.equal(parseAmount("0,5"), 0.5);
  assert.equal(parseAmount("  2 "), 2);
  assert.equal(parseAmount("10000"), 10_000);
  assert.equal(parseAmount("1.25"), 1.25);
});

test("parseAmount refuses what the store cannot hold, without rounding", () => {
  for (const raw of ["", " ", "0", "0.00", "10000.01", "1.005", "-1", "1e3", "abc", "1.", ".5", "1,2,3"]) {
    assert.ok(parseAmount(raw) === null, raw);
  }
  assert.ok(parseAmount("9".repeat(400)) === null);
});

test("every amount parseAmount reads is one the log stores as given", () => {
  for (const typed of ["0.5", "0,5", " 2 ", "10000", "0.29", "1,1"]) {
    const value = parseAmount(typed);
    assert.ok(value !== null && isStorableAmount(value), typed);
  }
});
