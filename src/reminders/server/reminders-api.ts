import "server-only";
import { Data, Effect, type Layer } from "effect";
import { OUTCOME_DAYS_KEPT, dayOf } from "@/alerts/outcomes";
import { recordOutcome } from "@/alerts/record";
import { DAY_MS } from "@/inbox/limits";
import { clientIpBucket } from "../../server/client-ip.ts";
import { cronAuthorization } from "../../server/cron-auth.ts";
import { json, sameOrigin } from "../../server/http.ts";
import { respond, type Answers } from "../../server/respond.ts";
import { Store } from "../../server/services.ts";
import { signInIpKey, type ServerStore } from "../../server/store.ts";
import { hashToken } from "../../server/tokens.ts";
import { remindersEnabled } from "../flag.ts";
import { LATE_MS, MAX_BODY_BYTES, MAX_DEVICES, NEW_DEVICES_PER_NETWORK, SEND_BATCH, SEND_BUDGET_MS } from "../limits.ts";
import { DEVICE_SECRET, parsePutBody } from "./parse.ts";
import { pushPayload, type SendPush, type Vapid } from "./push.ts";

// Nothing in this file logs a request body, a notification's text or a device secret.

class NoDevice extends Data.TaggedError("NoDevice") {}
class CrossOrigin extends Data.TaggedError("CrossOrigin") {}
class UnsupportedMedia extends Data.TaggedError("UnsupportedMedia") {}
class TooLarge extends Data.TaggedError("TooLarge") {}
class BadRequest extends Data.TaggedError("BadRequest") {}
class Unavailable extends Data.TaggedError("Unavailable") {}
class Full extends Data.TaggedError("Full") {}
class Busy extends Data.TaggedError("Busy") {}
class NoSecret extends Data.TaggedError("NoSecret") {}
class WrongBearer extends Data.TaggedError("WrongBearer") {}

type RemindersFailure = NoDevice | CrossOrigin | UnsupportedMedia | TooLarge | BadRequest | Unavailable | Full | Busy;
type SenderFailure = NoSecret | WrongBearer | Unavailable;

const answers: Answers<RemindersFailure> = {
  NoDevice: () => json({}, 401),
  CrossOrigin: () => json({}, 403),
  UnsupportedMedia: () => json({}, 415),
  TooLarge: () => json({}, 413),
  BadRequest: () => json({}, 400),
  Unavailable: () => json({ reason: "unavailable" }, 503),
  Full: () => json({ reason: "full" }, 503),
  Busy: () => json({ reason: "busy" }, 429),
};

const senderAnswers: Answers<SenderFailure> = {
  // A 5xx, so the daily report counts it: with no secret no reminder is ever sent.
  NoSecret: () => json({ reason: "no-secret" }, 503),
  WrongBearer: () => new Response(null, { status: 401 }),
  Unavailable: () => json({ reason: "unavailable" }, 503),
};

/** The device's key in the store: the hash of the secret in `Authorization: Bearer`. */
function deviceOf(request: Request): string | null {
  const match = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "");
  return match && DEVICE_SECRET.test(match[1]) ? hashToken(match[1]) : null;
}

function isJson(request: Request): boolean {
  return request.headers.get("content-type")?.toLowerCase().startsWith("application/json") ?? false;
}

const boundedText = (request: Request) =>
  Effect.gen(function* () {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return yield* Effect.fail(new TooLarge());
    const text = yield* Effect.promise(() => request.text());
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return yield* Effect.fail(new TooLarge());
    return text;
  });

const put = (request: Request, vapid: () => Vapid | null) =>
  Effect.gen(function* () {
    if (!sameOrigin(request)) return yield* Effect.fail(new CrossOrigin());
    const device = deviceOf(request);
    if (!device) return yield* Effect.fail(new NoDevice());
    if (!vapid()) return yield* Effect.fail(new Unavailable());
    if (!isJson(request)) return yield* Effect.fail(new UnsupportedMedia());
    const now = Date.now();
    const body = parsePutBody(yield* boundedText(request), now);
    if (!body) return yield* Effect.fail(new BadRequest());
    const store = yield* Store;
    // The same key as the sign-in limit's: the hash of the network, never its address.
    const network = { key: signInIpKey(clientIpBucket((name) => request.headers.get(name))), max: NEW_DEVICES_PER_NETWORK };
    const result = yield* Effect.promise(() =>
      store.putReminders(device, body.push, body.notifications, now, MAX_DEVICES, network),
    );
    if (result === "full") return yield* Effect.fail(new Full());
    if (result === "busy") return yield* Effect.fail(new Busy());
    return json({ ok: true });
  });

const remove = (request: Request) =>
  Effect.gen(function* () {
    if (!sameOrigin(request)) return yield* Effect.fail(new CrossOrigin());
    const device = deviceOf(request);
    if (!device) return yield* Effect.fail(new NoDevice());
    const store = yield* Store;
    yield* Effect.promise(() => store.deleteReminderDevice(device));
    return json({ ok: true });
  });

/**
 * Claims a batch at a time and pushes it in parallel, until nothing is due or the budget is spent.
 * A claim marks its rows sent, so claiming only what this run can push keeps a function killed at
 * its time limit from taking reminders with it: what is not claimed waits for the next run.
 */
export async function pushDue(store: ServerStore, keys: Vapid, sendPush: SendPush, now: number, deadline: () => boolean) {
  const counts = { sent: 0, gone: 0, failed: 0 };
  // By endpoint, not device: a phone that sent a new subscription since is a device to push to.
  const gone = new Set<string>();
  while (!deadline()) {
    const batch = await store.claimDueReminders(now, LATE_MS, SEND_BATCH);
    const results = await Promise.all(
      batch.map(async (reminder) =>
        gone.has(reminder.push.endpoint) ? null : { reminder, result: await sendPush(reminder.push, pushPayload(reminder), keys) },
      ),
    );
    for (const sent of results) {
      if (!sent) continue;
      counts[sent.result] += 1;
      // The browser dropped this subscription: nothing reaches the device until the phone sends a
      // new one, which the endpoint check keeps if it arrived in between.
      if (sent.result === "gone" && !gone.has(sent.reminder.push.endpoint)) {
        gone.add(sent.reminder.push.endpoint);
        await store.deleteReminderDevice(sent.reminder.device, sent.reminder.push.endpoint);
      }
      if (sent.result === "failed") await recordOutcome("cron.reminders", "push-failed", now, store);
    }
    if (batch.length < SEND_BATCH) break;
  }
  return counts;
}

async function prune(store: ServerStore, now: number) {
  let pruned: Awaited<ReturnType<ServerStore["pruneReminders"]>> | null = null;
  try {
    pruned = await store.pruneReminders(now);
  } catch (error) {
    console.error("[naptap] reminders: the prune failed", error);
    await recordOutcome("cron.reminders", "prune-failed", now, store);
  }
  try {
    // The daily cleanup drops these too, but it is the cloud copy's and a 404 while that is off,
    // and the counts this route and PUT keep would then never go.
    await store.dropOutcomeCounts(dayOf(now - OUTCOME_DAYS_KEPT * DAY_MS));
  } catch (error) {
    console.error("[naptap] reminders: dropping old outcome counts failed", error);
    await recordOutcome("cron.reminders", "counts-prune-failed", now, store);
  }
  return pruned;
}

const send = (request: Request, vapid: () => Vapid | null, sendPush: SendPush) =>
  Effect.gen(function* () {
    const started = Date.now();
    const authorization = cronAuthorization(request);
    if (authorization === "no-secret") return yield* Effect.fail(new NoSecret());
    if (authorization === "wrong-bearer") return yield* Effect.fail(new WrongBearer());
    const store = yield* Store;
    // First, and whatever else fails: the retention the ADR states rests on it. A prune that
    // fails is counted and the run still sends, because reminders are due now and the next run
    // prunes again.
    const pruned = yield* Effect.promise(() => prune(store, started));
    const keys = vapid();
    if (!keys) return yield* Effect.fail(new Unavailable());
    const counts = yield* Effect.promise(() =>
      pushDue(store, keys, sendPush, started, () => Date.now() - started > SEND_BUDGET_MS),
    );
    return json({ ...counts, pruned });
  });

/** /api/reminders and the sender over the given services, keys and push: production in route.ts. */
export function reminderRoutes(services: Layer.Layer<Store>, vapid: () => Vapid | null, sendPush: SendPush) {
  const route = { enabled: remindersEnabled, services };
  return {
    /**
     * PUT /api/reminders  Authorization: Bearer <device secret>  { push, notifications }
     * Replaces this device's push subscription and its list (ADR 0012). Origin is checked against
     * Host, like every write from the phone.
     */
    PUT: (request: Request) => respond(route, put(request, vapid), answers),
    /** DELETE /api/reminders  Authorization: Bearer <device secret>: reminders off on this phone. */
    DELETE: (request: Request) => respond(route, remove(request), answers),
    /**
     * GET /api/cron/reminders: sends what has come due. A Vercel Schedule calls it every 15
     * minutes, with CRON_SECRET as for the cleanup.
     */
    SEND: (request: Request) => respond(route, send(request, vapid, sendPush), senderAnswers),
  };
}
