import "server-only";
import { Data, Effect } from "effect";
import { parseLog } from "@/naptap/storage/storage.ts";
import { ACCOUNT_HEADER } from "../client.ts";
import { cloudBackupEnabled } from "../flag.ts";
import { hashState, snapshotJson, snapshotOf, summarizeSnapshot } from "../snapshot.ts";
import { json, sameOrigin } from "./http.ts";
import { getStore } from "./index.ts";
import { respond, type Answers } from "./respond.ts";
import { currentAccount } from "./session.ts";
import type { Backup } from "./store.ts";

const MAX_BODY_CHARS = 4 * 1024 * 1024;

function summaryOf(body: string) {
  const state = parseLog(JSON.parse(body));
  return state ? summarizeSnapshot(snapshotOf(state)) : null;
}

function conflict(version: number, backup: Backup | null): Response {
  return json(
    { version, hash: backup?.bodyHash ?? null, summary: backup ? summaryOf(backup.body) : null },
    409,
  );
}

// Which account the phone believes it is linked to. The session cookie can change under a
// tab (another tab signs out and into a different account), so every request says whom it is
// for, and the server refuses when that is not the session's account.
function wrongAccount(): Response {
  return json({ error: "wrong-account" }, 401);
}

type PutBody = { accountId: string; baseVersion: number; hash: string; body: string };

function parsePutBody(text: string): PutBody | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { accountId, baseVersion, hash, body } = value as Record<string, unknown>;
  if (typeof accountId !== "string" || accountId === "") return null;
  if (typeof baseVersion !== "number" || !Number.isSafeInteger(baseVersion) || baseVersion < 0) {
    return null;
  }
  if (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) return null;
  if (typeof body !== "string") return null;
  return { accountId, baseVersion, hash, body };
}

// One tagged error per way a backup route ends without success. `answers` maps every tag to its
// Response, typed over the whole union: a tag added here without an answer fails tsc.
class FlagOff extends Data.TaggedError("FlagOff") {}
class NoSession extends Data.TaggedError("NoSession") {}
class CrossOrigin extends Data.TaggedError("CrossOrigin") {}
class ConsentRequired extends Data.TaggedError("ConsentRequired") {}
class UnsupportedMedia extends Data.TaggedError("UnsupportedMedia") {}
class TooLarge extends Data.TaggedError("TooLarge") {}
class BadRequest extends Data.TaggedError("BadRequest") {}
class WrongAccount extends Data.TaggedError("WrongAccount") {}
class NoAccount extends Data.TaggedError("NoAccount") {}
class Conflict extends Data.TaggedError("Conflict")<{ version: number; backup: Backup | null }> {}
class NoBackup extends Data.TaggedError("NoBackup") {}

type BackupFailure =
  | FlagOff
  | NoSession
  | CrossOrigin
  | ConsentRequired
  | UnsupportedMedia
  | TooLarge
  | BadRequest
  | WrongAccount
  | NoAccount
  | Conflict
  | NoBackup;

const answers: Answers<BackupFailure> = {
  FlagOff: () => new Response(null, { status: 404 }),
  NoSession: () => json({}, 401),
  CrossOrigin: () => json({}, 403),
  ConsentRequired: () => json({ error: "consent-required" }, 403),
  UnsupportedMedia: () => json({}, 415),
  TooLarge: () => json({}, 413),
  BadRequest: () => json({}, 400),
  WrongAccount: () => wrongAccount(),
  NoAccount: () => json({}, 401),
  Conflict: ({ version, backup }) => conflict(version, backup),
  NoBackup: () => json({}, 404),
};

// A store or session call is wrapped with Effect.promise, never Effect.tryPromise: a throw (the
// JSON store in production, a lost connection) is a defect, so runPromise rejects with it and
// Next answers 500 as before. tryPromise would put it in the typed channel next to the tags.
const put = (request: Request) =>
  Effect.gen(function* () {
    if (!cloudBackupEnabled()) return yield* Effect.fail(new FlagOff());
    const account = yield* Effect.promise(() => currentAccount());
    if (!account) return yield* Effect.fail(new NoSession());
    if (!sameOrigin(request)) return yield* Effect.fail(new CrossOrigin());
    // Nothing is stored for an account that has not agreed to the privacy note, whatever the phone
    // sends: the screen asks before the link, and this is the check that does not depend on it.
    if (!(yield* Effect.promise(() => getStore().consentVersion(account.id)))) {
      return yield* Effect.fail(new ConsentRequired());
    }
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return yield* Effect.fail(new UnsupportedMedia());
    }
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_BODY_CHARS) return yield* Effect.fail(new TooLarge());
    const text = yield* Effect.promise(() => request.text());
    if (text.length > MAX_BODY_CHARS) return yield* Effect.fail(new TooLarge());
    const body = parsePutBody(text);
    if (!body) return yield* Effect.fail(new BadRequest());
    if (body.accountId !== account.id) return yield* Effect.fail(new WrongAccount());

    let state;
    try {
      state = parseLog(JSON.parse(body.body));
    } catch {
      return yield* Effect.fail(new BadRequest());
    }
    if (!state || hashState(state) !== body.hash) return yield* Effect.fail(new BadRequest());

    const result = yield* Effect.promise(() =>
      getStore().putBackup(
        account.id,
        body.baseVersion,
        body.hash,
        snapshotJson(snapshotOf(state)),
        Date.now(),
      ),
    );
    if (result.ok) return json({ version: result.version });
    if ("noAccount" in result) return yield* Effect.fail(new NoAccount());
    return yield* Effect.fail(new Conflict({ version: result.version, backup: result.backup }));
  });

/**
 * PUT /api/backup  { accountId, baseVersion, hash, body }
 * `accountId` is the account the phone is linked to: 401 `wrong-account` when the session is
 * another one, with nothing stored.
 * `baseVersion` is the version the phone last uploaded or restored; 0 when the account
 * has no backup yet. `body` is the snapshot text (snapshotJson) and `hash` is its hashState.
 */
export function putBackupRequest(request: Request): Promise<Response> {
  return respond(put(request), answers);
}

const read = (request?: Request) =>
  Effect.gen(function* () {
    if (!cloudBackupEnabled()) return yield* Effect.fail(new FlagOff());
    const account = yield* Effect.promise(() => currentAccount());
    if (!account) return yield* Effect.fail(new NoSession());
    const expected = request?.headers.get(ACCOUNT_HEADER) ?? null;
    if (expected !== null) {
      if (expected === "") return yield* Effect.fail(new BadRequest());
      if (expected !== account.id) return yield* Effect.fail(new WrongAccount());
    }
    const backup = yield* Effect.promise(() => getStore().getBackup(account.id));
    if (!backup) return yield* Effect.fail(new NoBackup());
    return json({
      version: backup.version,
      hash: backup.bodyHash,
      body: backup.body,
      summary: summaryOf(backup.body),
    });
  });

/**
 * GET /api/backup: the current snapshot, or 404 when the account has none yet. The phone sends
 * the account it is linked to in `x-naptap-account`; when it is there, it must be the session's
 * (401 `wrong-account`, no snapshot) and not empty (400).
 */
export function getBackupRequest(request?: Request): Promise<Response> {
  return respond(read(request), answers);
}
