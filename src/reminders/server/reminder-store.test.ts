import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, test } from "vitest";
import { postgresImplementations, type StoreImplementation } from "../../server/postgres-test.ts";
import { createStore, filePersistence, memoryPersistence } from "../../server/store.ts";
import { DEVICE_KEPT_MS, DEVICE_STARTS_KEPT_MS, LATE_MS, NOTIFICATION_KEPT_MS } from "../limits.ts";

const directory = mkdtempSync(join(tmpdir(), "naptap-reminders-"));
let files = 0;

const implementations: StoreImplementation[] = [
  { name: "memory", make: () => createStore(memoryPersistence()) },
  { name: "file", make: () => createStore(filePersistence(join(directory, `store-${files++}.json`))) },
  ...(await postgresImplementations()),
];

const T0 = Date.parse("2026-12-04T20:00:00.000Z");
const MIN = 60_000;
const HOUR = 60 * MIN;
const push = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: "BKey", auth: "auth" };
const other = { endpoint: "https://web.push.apple.com/xyz", p256dh: "BOther", auth: "auth2" };
const third = { endpoint: "https://updates.push.services.mozilla.com/wpush/v2/q", p256dh: "BThird", auth: "auth3" };
const note = (at: number, tag = "daily:medicine:20:00") => ({ at, title: "Remédio", body: "Lembrete das 20:00.", tag });

for (const { name, make, reset } of implementations) {
  describe(`${name} reminder store`, () => {
    beforeEach(async () => {
      await reset?.();
    });

    test("a due notification is claimed once, with its device's subscription", async () => {
      const store = make();
      assert.equal(await store.putReminders("dev-a", push, [note(T0), note(T0 + 60 * MIN)], T0 - MIN, 10), "ok");
      assert.deepEqual(await store.claimDueReminders(T0 - 1, LATE_MS, 1_000), []);
      assert.deepEqual(await store.claimDueReminders(T0 + 5 * MIN, LATE_MS, 1_000), [
        { device: "dev-a", push, ...note(T0) },
      ]);
      assert.deepEqual(await store.claimDueReminders(T0 + 10 * MIN, LATE_MS, 1_000), []);
    });

    test("a claim takes the earliest up to its limit, and the next claim the rest", async () => {
      const store = make();
      await store.putReminders("dev-a", push, [note(T0 - 2 * MIN, "a"), note(T0 - MIN, "b")], T0 - 5 * MIN, 10);
      await store.putReminders("dev-b", other, [note(T0 - 3 * MIN, "c")], T0 - 5 * MIN, 10);
      assert.deepEqual((await store.claimDueReminders(T0, LATE_MS, 2)).map((d) => d.tag), ["c", "a"]);
      assert.deepEqual((await store.claimDueReminders(T0, LATE_MS, 2)).map((d) => d.tag), ["b"]);
      assert.deepEqual(await store.claimDueReminders(T0, LATE_MS, 2), []);
    });

    test("a device is removed for a gone endpoint only while it still pushes there", async () => {
      const store = make();
      await store.putReminders("dev-a", other, [note(T0)], T0 - MIN, 10);
      await store.deleteReminderDevice("dev-a", push.endpoint);
      assert.equal((await store.claimDueReminders(T0 + MIN, LATE_MS, 1_000)).length, 1);
      await store.deleteReminderDevice("dev-a", other.endpoint);
      assert.equal(await store.putReminders("dev-b", push, [], T0, 1), "ok");
    });

    test("a notification more than an hour late is never sent", async () => {
      const store = make();
      await store.putReminders("dev-a", push, [note(T0)], T0 - MIN, 10);
      assert.deepEqual(await store.claimDueReminders(T0 + LATE_MS, LATE_MS, 1_000), []);
    });

    test("a new list replaces the old one, and one already sent that comes again stays sent", async () => {
      const store = make();
      await store.putReminders("dev-a", push, [note(T0), note(T0, "after:breast")], T0 - MIN, 10);
      assert.equal((await store.claimDueReminders(T0 + MIN, LATE_MS, 1_000)).length, 2);
      // The phone sends its list again a minute later, without the feed reminder (it was logged).
      await store.putReminders("dev-a", other, [note(T0), note(T0 + 30 * MIN, "after:breast")], T0 + 2 * MIN, 10);
      assert.deepEqual(await store.claimDueReminders(T0 + 3 * MIN, LATE_MS, 1_000), []);
      assert.deepEqual(await store.claimDueReminders(T0 + 30 * MIN, LATE_MS, 1_000), [
        { device: "dev-a", push: other, ...note(T0 + 30 * MIN, "after:breast") },
      ]);
    });

    test("a new device past the cap is refused, and a known one still updates", async () => {
      const store = make();
      assert.equal(await store.putReminders("dev-a", push, [], T0, 1), "ok");
      assert.equal(await store.putReminders("dev-b", other, [note(T0)], T0, 1), "full");
      assert.deepEqual(await store.claimDueReminders(T0 + MIN, LATE_MS, 1_000), []);
      assert.equal(await store.putReminders("dev-a", push, [note(T0)], T0 - MIN, 1), "ok");
      assert.equal((await store.claimDueReminders(T0 + MIN, LATE_MS, 1_000)).length, 1);
    });

    test("deleting a device takes its list, and deleting it again is nothing", async () => {
      const store = make();
      await store.putReminders("dev-a", push, [note(T0)], T0 - MIN, 10);
      await store.deleteReminderDevice("dev-a");
      await store.deleteReminderDevice("dev-a");
      assert.deepEqual(await store.claimDueReminders(T0 + MIN, LATE_MS, 1_000), []);
      assert.equal(await store.putReminders("dev-a", push, [], T0, 1), "ok");
    });

    test("one that is new to the list and already past is never sent; one that was there still is", async () => {
      const store = make();
      await store.putReminders("dev-a", push, [note(T0, "kept")], T0 - 5 * MIN, 10);
      // At 20:30 the list holds 20:00 again, and a 20:05 the parent just added (or an edit made).
      await store.putReminders("dev-a", push, [note(T0, "kept"), note(T0 + 5 * MIN, "new")], T0 + 30 * MIN, 10);
      assert.deepEqual((await store.claimDueReminders(T0 + 31 * MIN, LATE_MS, 1_000)).map((d) => d.tag), ["kept"]);
      // A device's first list is all new: what is past in it is not sent either.
      await store.putReminders("dev-b", other, [note(T0, "first")], T0 + 30 * MIN, 10);
      assert.deepEqual(await store.claimDueReminders(T0 + 31 * MIN, LATE_MS, 1_000), []);
    });

    test("a device that sends a subscription another device had takes it over, with its list's marks, and no new place", async () => {
      const store = make();
      await store.putReminders("dev-a", push, [note(T0, "a"), note(T0, "both")], T0 - MIN, 10);
      await store.putReminders("dev-b", push, [note(T0, "b")], T0 - MIN, 10);
      assert.deepEqual(
        (await store.claimDueReminders(T0 + MIN, LATE_MS, 1_000)).map((d) => `${d.device} ${d.tag}`),
        ["dev-b b"],
      );
      // dev-a's "both" was on the server before its time: dev-c, which takes the subscription
      // after that time, still sends it.
      await store.putReminders("dev-a", other, [note(T0, "both")], T0 - MIN, 10);
      assert.equal(await store.putReminders("dev-c", other, [note(T0, "both")], T0 + 2 * MIN, 1), "ok");
      assert.deepEqual(
        (await store.claimDueReminders(T0 + 3 * MIN, LATE_MS, 1_000)).map((d) => `${d.device} ${d.tag}`),
        ["dev-c both"],
      );
    });

    test("a network starts only so many devices a day; a known device and another network still can", async () => {
      const store = make();
      const home = { key: "net-home", max: 2 };
      assert.equal(await store.putReminders("dev-a", push, [], T0, 10, home), "ok");
      assert.equal(await store.putReminders("dev-b", other, [], T0 + MIN, 10, home), "ok");
      assert.equal(await store.putReminders("dev-c", third, [], T0 + 2 * MIN, 10, home), "busy");
      assert.equal(await store.putReminders("dev-a", push, [note(T0 + HOUR)], T0 + 3 * MIN, 10, home), "ok");
      assert.equal(await store.putReminders("dev-c", third, [], T0 + 3 * MIN, 10, { key: "net-cafe", max: 2 }), "ok");
      // Turned off and on again, a device is the same start; its place goes to no other device.
      await store.deleteReminderDevice("dev-b");
      assert.equal(await store.putReminders("dev-b", other, [], T0 + 4 * MIN, 10, home), "ok");
      await store.deleteReminderDevice("dev-b");
      assert.equal(await store.putReminders("dev-d", other, [], T0 + 5 * MIN, 10, home), "busy");
      // A phone that lost its secret but kept its subscription is that phone: no new start.
      assert.equal(await store.putReminders("dev-e", push, [], T0 + 5 * MIN, 10, home), "ok");
      // A day after the first start, the prune drops it and one more can start.
      await store.pruneReminders(T0 + DEVICE_STARTS_KEPT_MS);
      assert.equal(await store.putReminders("dev-d", other, [], T0 + DEVICE_STARTS_KEPT_MS, 10, home), "ok");
    });

    test("the prune drops notifications a day past their time and devices quiet for 30 days", async () => {
      const store = make();
      await store.putReminders("quiet", push, [note(T0)], T0, 10);
      await store.putReminders("busy", other, [note(T0), note(T0 + DEVICE_KEPT_MS)], T0 + 2 * MIN, 10);
      assert.deepEqual(await store.pruneReminders(T0 + NOTIFICATION_KEPT_MS - 1), { devices: 0, notifications: 0 });
      assert.deepEqual(await store.pruneReminders(T0 + NOTIFICATION_KEPT_MS), { devices: 0, notifications: 2 });
      assert.deepEqual(await store.pruneReminders(T0 + DEVICE_KEPT_MS), { devices: 1, notifications: 0 });
      assert.deepEqual(await store.claimDueReminders(T0 + DEVICE_KEPT_MS, LATE_MS, 1_000), [
        { device: "busy", push: other, ...note(T0 + DEVICE_KEPT_MS) },
      ]);
      assert.equal(await store.putReminders("new", third, [], T0 + DEVICE_KEPT_MS, 2), "ok");
    });
  });
}
