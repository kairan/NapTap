import "server-only";
import { Data, Effect, type Layer } from "effect";
import { recordOutcome } from "@/alerts/record";
import { cronAuthorization } from "../../server/cron-auth.ts";
import { json, sameOrigin } from "../../server/http.ts";
import { respond, type Answers } from "../../server/respond.ts";
import { Store } from "../../server/services.ts";
import { hashToken } from "../../server/tokens.ts";
import { remindersEnabled } from "../flag.ts";
import { LATE_MS, MAX_BODY_BYTES, MAX_DEVICES } from "../limits.ts";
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
class NoSecret extends Data.TaggedError("NoSecret") {}
class WrongBearer extends Data.TaggedError("WrongBearer") {}

type RemindersFailure = NoDevice | CrossOrigin | UnsupportedMedia | TooLarge | BadRequest | Unavailable | Full;
type SenderFailure = NoSecret | WrongBearer | Unavailable;

const answers: Answers<RemindersFailure> = {
  NoDevice: () => json({}, 401),
  CrossOrigin: () => json({}, 403),
  UnsupportedMedia: () => json({}, 415),
  TooLarge: () => json({}, 413),
  BadRequest: () => json({}, 400),
  Unavailable: () => json({ reason: "unavailable" }, 503),
  Full: () => json({ reason: "full" }, 503),
};

const senderAnswers: Answers<SenderFailure> = {
  NoSecret: () => new Response(null, { status: 401 }),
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
    const result = yield* Effect.promise(() =>
      store.putReminders(device, body.push, body.notifications, now, MAX_DEVICES),
    );
    if (result === "full") return yield* Effect.fail(new Full());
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

const send = (request: Request, vapid: () => Vapid | null, sendPush: SendPush) =>
  Effect.gen(function* () {
    const authorization = cronAuthorization(request);
    if (authorization === "no-secret") return yield* Effect.fail(new NoSecret());
    if (authorization === "wrong-bearer") return yield* Effect.fail(new WrongBearer());
    const keys = vapid();
    if (!keys) return yield* Effect.fail(new Unavailable());
    const store = yield* Store;
    const now = Date.now();
    const due = yield* Effect.promise(() => store.claimDueReminders(now, LATE_MS));
    const counts = { sent: 0, gone: 0, failed: 0 };
    for (const reminder of due) {
      const result = yield* Effect.promise(() => sendPush(reminder.push, pushPayload(reminder), keys));
      counts[result] += 1;
      // The phone took notifications away, or the browser dropped the subscription: nothing will
      // reach this device again until it sends a new one.
      if (result === "gone") yield* Effect.promise(() => store.deleteReminderDevice(reminder.device));
      if (result === "failed") yield* Effect.promise(() => recordOutcome("cron.reminders", "push-failed", now, store));
    }
    const pruned = yield* Effect.promise(() => store.pruneReminders(now));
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
