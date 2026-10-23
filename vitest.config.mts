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
    // Playwright specs in e2e/ run with `npm run e2e`, not here.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
