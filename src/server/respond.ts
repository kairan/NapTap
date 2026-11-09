import "server-only";
import { Effect, type Layer } from "effect";

/** A route's answer for each way it ends without success, keyed by tag. */
export type Answers<F extends { readonly _tag: string }> = {
  [K in F as K["_tag"]]: (failure: K) => Response;
};

/** The feature flag a route sits behind, and the services its program runs on. */
export type Route<R> = { readonly enabled: () => boolean; readonly services: Layer.Layer<R> };

/**
 * The edge of a route in Effect (ADR 0004): a typed failure becomes its answer, and the table is
 * typed over the program's whole failure union, so a tag with no answer fails tsc. A throw in a
 * call wrapped with Effect.promise, or in building the services, is a defect, not a failure:
 * runPromise rejects with that same error and Next answers 500, as for a plain async route.
 *
 * With its flag off a route does not exist: 404 before the services are built, so a host with the
 * feature off needs no DATABASE_URL and the store is never touched (routes.test.ts).
 */
export function respond<F extends { readonly _tag: string }, R>(
  route: Route<R>,
  program: Effect.Effect<Response, F, R>,
  answers: Answers<F>,
): Promise<Response> {
  if (!route.enabled()) return Promise.resolve(new Response(null, { status: 404 }));
  return Effect.runPromise(
    program.pipe(
      // The mapped table cannot be indexed by a tag of the union without this cast.
      Effect.catch((failure: F) =>
        Effect.succeed((answers[failure._tag as keyof Answers<F>] as (failure: F) => Response)(failure)),
      ),
      Effect.provide(route.services),
    ),
  );
}
