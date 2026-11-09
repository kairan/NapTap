// @vitest-environment node
import assert from "node:assert/strict";
import { afterEach, describe, test, vi } from "vitest";
import { assertTestDatabaseUrl, openRealPostgres } from "./postgres-test.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the real-Postgres test guard", () => {
  test("accepts a local server and a database named *_test", () => {
    assert.doesNotThrow(() => assertTestDatabaseUrl("postgres://u:p@localhost:5432/anything", ""));
    assert.doesNotThrow(() => assertTestDatabaseUrl("postgres://u:p@127.0.0.1/naptap", ""));
    assert.doesNotThrow(() => assertTestDatabaseUrl("postgres://u:p@[::1]:5432/naptap", ""));
    assert.doesNotThrow(() => assertTestDatabaseUrl("postgres://u:p@db.example.com/naptap_test", ""));
  });

  test("refuses a remote host with a database that is not named *_test", () => {
    assert.throws(
      () => assertTestDatabaseUrl("postgres://u:p@ep-quiet-123.eu-central-1.aws.neon.tech/neondb", ""),
      /refusing to run/,
    );
    assert.throws(() => assertTestDatabaseUrl("postgres://u:p@db.example.com/naptap_test_prod", ""), /refusing/);
  });

  test("refuses the app's own DATABASE_URL, and a value that is not a URL", () => {
    assert.throws(
      () => assertTestDatabaseUrl("postgres://u:p@localhost/naptap_test", "postgres://u:p@localhost/naptap_test"),
      /must not be DATABASE_URL/,
    );
    assert.throws(() => assertTestDatabaseUrl("not a url", ""), /not a URL/);
  });

  test("no server configured is a skip, unless the run requires one", async () => {
    vi.stubEnv("NAPTAP_TEST_DATABASE_URL", "");
    vi.stubEnv("NAPTAP_REQUIRE_POSTGRES", "");
    assert.ok((await openRealPostgres()) === null);
    vi.stubEnv("NAPTAP_REQUIRE_POSTGRES", "1");
    await assert.rejects(openRealPostgres(), /NAPTAP_REQUIRE_POSTGRES/);
  });

  test("a server that is configured but unreachable is a failure, never a skip", async () => {
    vi.stubEnv("NAPTAP_TEST_DATABASE_URL", "postgres://u:p@127.0.0.1:1/naptap_test");
    await assert.rejects(openRealPostgres());
  });
});
