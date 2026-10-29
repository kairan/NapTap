// @vitest-environment node
import assert from "node:assert/strict";
import { test } from "vitest";
import { clientIpBucket } from "./client-ip.ts";

const from = (headers: Record<string, string>) => (name: string) => headers[name] ?? null;

test("the platform's own header wins over the ones a client could have sent", () => {
  const read = from({
    "x-vercel-forwarded-for": "203.0.113.7",
    "x-real-ip": "198.51.100.1",
    "x-forwarded-for": "192.0.2.1",
  });
  assert.equal(clientIpBucket(read), "203.0.113.7");
});

test("x-real-ip comes next, then x-forwarded-for", () => {
  assert.equal(clientIpBucket(from({ "x-real-ip": "198.51.100.1", "x-forwarded-for": "192.0.2.1" })), "198.51.100.1");
  assert.equal(clientIpBucket(from({ "x-forwarded-for": "192.0.2.1" })), "192.0.2.1");
});

test("x-forwarded-for is read from the right: the entries on the left are the client's to write", () => {
  assert.equal(clientIpBucket(from({ "x-forwarded-for": "1.1.1.1, 2.2.2.2 , 203.0.113.9" })), "203.0.113.9");
});

test("a header that is not an address is skipped, and no address at all is one shared bucket", () => {
  assert.equal(clientIpBucket(from({ "x-real-ip": "not-an-ip", "x-forwarded-for": "192.0.2.1" })), "192.0.2.1");
  assert.equal(clientIpBucket(from({ "x-real-ip": "203.0.113.7:4000", "x-forwarded-for": "garbage" })), "unknown");
  assert.equal(clientIpBucket(from({})), "unknown");
});

test("an IPv4 address mapped into IPv6 is the IPv4 address", () => {
  assert.equal(clientIpBucket(from({ "x-real-ip": "::ffff:203.0.113.7" })), "203.0.113.7");
});

test("an IPv6 address is bucketed by its /64, since one subscriber holds the whole range", () => {
  const a = clientIpBucket(from({ "x-real-ip": "2001:DB8:1:2:aaaa:bbbb:cccc:dddd" }));
  const b = clientIpBucket(from({ "x-real-ip": "2001:db8:1:2::1" }));
  const other = clientIpBucket(from({ "x-real-ip": "2001:db8:1:3::1" }));
  assert.equal(a, "2001:db8:1:2::/64");
  assert.equal(b, a);
  assert.notEqual(other, a);
  assert.equal(clientIpBucket(from({ "x-real-ip": "::1" })), "0:0:0:0::/64");
});
