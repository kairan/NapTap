import assert from "node:assert/strict";
import { test } from "vitest";
import { GRACE_MS, HORIZON_MS, MAX_NOTIFICATIONS } from "@/naptap/domain/reminders.ts";
import { DAY_MS } from "../../inbox/limits.ts";
import { isPushEndpoint, parsePutBody } from "./parse.ts";

const NOW = Date.parse("2026-12-04T20:00:00.000Z");
const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc:def",
  expirationTime: null,
  keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" },
};
const note = { at: NOW + 60_000, title: "Remédio", body: "Lembrete das 20:01.", tag: "daily:medicine:20:01" };
const body = (extra: Record<string, unknown> = {}) => JSON.stringify({ push: subscription, notifications: [note], ...extra });

test("only the push services of the browsers are endpoints the server will post to", () => {
  for (const ok of [
    "https://fcm.googleapis.com/fcm/send/x",
    "https://updates.push.services.mozilla.com/wpush/v2/x",
    "https://web.push.apple.com/QGu",
    "https://wns2-par02p.notify.windows.com/w/?token=x",
  ]) {
    assert.equal(isPushEndpoint(ok), true, ok);
  }
  for (const bad of [
    "http://fcm.googleapis.com/fcm/send/x",
    "https://fcm.googleapis.com:8443/x",
    "https://user:pw@fcm.googleapis.com/x",
    "https://fcm.googleapis.com.evil.example/x",
    "https://evilnotify.windows.com/x",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/x",
    "not a url",
    42,
  ]) {
    assert.equal(isPushEndpoint(bad), false, String(bad));
  }
});

test("a good body reads as the subscription and the list", () => {
  assert.deepEqual(parsePutBody(body(), NOW), {
    push: { endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
    notifications: [note],
  });
  assert.deepEqual(parsePutBody(body({ notifications: [] }), NOW)?.notifications, []);
});

test("anything the list cannot hold is refused, not fitted", () => {
  const refused = (extra: Record<string, unknown>) => assert.ok(parsePutBody(body(extra), NOW) === null, JSON.stringify(extra));
  refused({ push: { ...subscription, endpoint: "https://example.com/push" } });
  refused({ push: { ...subscription, keys: { p256dh: "a b", auth: "x" } } });
  refused({ notifications: "x" });
  refused({ notifications: Array.from({ length: MAX_NOTIFICATIONS + 1 }, (_, i) => ({ ...note, at: note.at + i })) });
  refused({ notifications: [note, note] });
  refused({ notifications: [{ ...note, at: 1.5 }] });
  refused({ notifications: [{ ...note, at: NOW - GRACE_MS - DAY_MS - 1 }] });
  refused({ notifications: [{ ...note, at: NOW + HORIZON_MS + DAY_MS + 1 }] });
  refused({ notifications: [{ ...note, title: "" }] });
  refused({ notifications: [{ ...note, title: "x".repeat(81) }] });
  refused({ notifications: [{ ...note, body: "x".repeat(201) }] });
  refused({ notifications: [{ ...note, tag: "" }] });
  refused({ notifications: [{ ...note, title: "a\u0000" }] });
  assert.ok(parsePutBody("{", NOW) === null);
  assert.ok(parsePutBody("[]", NOW) === null);
});

test("a title is counted in characters, so an emoji name fits as typed", () => {
  const title = "🛁".repeat(80);
  assert.equal(parsePutBody(body({ notifications: [{ ...note, title }] }), NOW)?.notifications[0].title, title);
});
