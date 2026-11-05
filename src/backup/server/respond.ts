import "server-only";
import { Effect } from "effect";

/** A route's answer for each way it ends without success, keyed by tag. */
export type Answers<F extends { readonly _tag: string }> = {
  [K in F as K["_tag"]]: (failure: K) => Response;
};

/**
 * The edge of a route in Effect (ADR 0004): a typed failure becomes its answer, and the table is
 * typed over the program's whole failure union, so a tag with no answer fails tsc. A throw in a
 * call wrapped with Effect.promise is a defect, not a failure: runPromise rejects with that same
 * error and Next answers 500, as for a plain async route.
 */
export function respond<F extends { readonly _tag: string }>(
  program: Effect.Effect<Response, F>,
  answers: Answers<F>,
): Promise<Response> {
  return Effect.runPromise(
    program.pipe(
      // The mapped table cannot be indexed by a tag of the union without this cast.
      Effect.catch((failure: F) =>
        Effect.succeed((answers[failure._tag as keyof Answers<F>] as (failure: F) => Response)(failure)),
      ),
    ),
  );
}
