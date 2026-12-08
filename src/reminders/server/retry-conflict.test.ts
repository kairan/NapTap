import assert from "node:assert/strict";
import { test } from "vitest";
import { retryConflict } from "./reminder-postgres.ts";

function failing(...errors: object[]) {
  let calls = 0;
  const run = async () => {
    const error = errors[calls];
    calls += 1;
    if (error) throw error;
    return "ok";
  };
  return { run, calls: () => calls };
}

test("a deadlock, or two devices meeting at the endpoint's index, is run again once", async () => {
  for (const error of [{ code: "40P01" }, { code: "23505", constraint: "reminder_devices_endpoint" }]) {
    const write = failing(error);
    assert.equal(await retryConflict(write.run), "ok");
    assert.equal(write.calls(), 2);
  }
});

test("any other error, or a second conflict, is thrown", async () => {
  const other = failing({ code: "23505", constraint: "reminder_notifications_pkey" });
  await assert.rejects(retryConflict(other.run));
  assert.equal(other.calls(), 1);
  const twice = failing({ code: "40P01" }, { code: "40P01" });
  await assert.rejects(retryConflict(twice.run));
  assert.equal(twice.calls(), 2);
});
