import assert from "node:assert/strict";
import { test } from "vitest";
import { failed, idle, loading, ok, valueOf, type Remote } from "./remote.ts";

// A screen draws each state through a switch; this one stands in for it.
function draw(remote: Remote<string>): string {
  switch (remote.kind) {
    case "idle":
      return "nothing asked";
    case "loading":
      return "waiting";
    case "ok":
      return `answer ${remote.value}`;
    case "error":
      return "failed, with a retry";
  }
}

test("each state draws as its own case, and only ok has an answer", () => {
  assert.equal(draw(idle), "nothing asked");
  assert.equal(draw(loading), "waiting");
  assert.equal(draw(ok("linked")), "answer linked");
  assert.equal(draw(failed(() => undefined)), "failed, with a retry");
  assert.equal(valueOf(ok("linked")), "linked");
  assert.ok(valueOf(idle) === null);
  assert.ok(valueOf(loading) === null);
  assert.ok(valueOf(failed(() => undefined)) === null);
});

test("a failure carries the retry it was made with", () => {
  let retried = 0;
  const remote = failed(() => void (retried += 1));
  assert.equal(remote.kind, "error");
  if (remote.kind === "error") remote.retry();
  assert.equal(retried, 1);
});
