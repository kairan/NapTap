import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import { timeLimit } from "./src/time-limit.mts";

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    alias: {
      "server-only": fileURLToPath(new URL("./src/server/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    // Node 25 and later ship their own `localStorage`, which shadows happy-dom's and is undefined
    // without a storage file. The tests want happy-dom's.
    execArgv: ["--no-experimental-webstorage"],
    // Vitest's own defaults on CI, a stricter share of them everywhere else (src/time-limit.mts),
    // so a test near CI's limit fails here before it merges.
    testTimeout: timeLimit(5_000),
    hookTimeout: timeLimit(10_000),
    // Starting happy-dom and the setup files was more than half the run when every file paid for
    // them. A `.ts` test runs in Node; one that needs a window says so with
    // `// @vitest-environment happy-dom` and gets the bare DOM, without the setup files.
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["src/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "happy-dom",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["./src/motion/vitest-setup.ts", "./src/naptap/vitest-dynamic-setup.tsx"],
        },
      },
    ],
    // Playwright specs in e2e/ run with `pnpm run e2e`, not here.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
