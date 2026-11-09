import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { STYLESHEETS } from "@/naptap/stylesheets.ts";

// The cascade is the order layout.tsx imports the stylesheets in. Tests read them through
// STYLESHEETS, so a sheet the layout loads but the list leaves out, or loads in another order,
// would let a test pass on CSS the app does not have.
function layoutSheets(source: string): string[] {
  return [...source.matchAll(/^import "@\/(naptap\/[^"]+\.css)";$/gm)].map(([, file]) => `src/${file}`);
}

test("layout.tsx imports exactly the stylesheets STYLESHEETS lists, in the same order", () => {
  const layout = readFileSync(join(process.cwd(), "src/app/layout.tsx"), "utf8");
  assert.deepEqual(layoutSheets(layout), [...STYLESHEETS]);
  for (const file of STYLESHEETS) assert.ok(existsSync(join(process.cwd(), file)), file);
});

test("the order check sees a sheet out of place", () => {
  const swapped = 'import "@/naptap/ui/ui.css";\nimport "@/naptap/shell.css";\n';
  assert.deepEqual(layoutSheets(swapped), ["src/naptap/ui/ui.css", "src/naptap/shell.css"]);
  assert.notDeepEqual(layoutSheets(swapped), STYLESHEETS.slice(0, 2));
});
