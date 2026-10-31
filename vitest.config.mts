import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    alias: {
      "server-only": fileURLToPath(new URL("./src/backup/server/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "happy-dom",
    setupFiles: ["./src/motion/vitest-setup.ts", "./src/daybook/vitest-dynamic-setup.tsx"],
    // Node 25 and later ship their own `localStorage`, which shadows happy-dom's and is undefined
    // without a storage file. The tests want happy-dom's.
    execArgv: ["--no-experimental-webstorage"],
    // Playwright specs in e2e/ run with `npm run e2e`, not here. Vendored agent skills carry
    // their own node:test suites.
    exclude: [...configDefaults.exclude, "e2e/**", ".agents/skills/**", ".claude/skills/**"],
  },
});
