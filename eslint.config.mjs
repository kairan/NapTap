import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    files: ["**/*.test.{ts,tsx}"],
    rules: {
      // A failing equal(value, null) makes Node print the whole value. For a DOM element
      // that is the page and its React tree, enough to fill the machine's memory.
      "no-restricted-syntax": [
        "error",
        {
          selector:
            'CallExpression[callee.object.name="assert"][callee.property.name=/^(equal|strictEqual|deepEqual|deepStrictEqual|notEqual|notStrictEqual)$/][arguments.1.type="Literal"][arguments.1.raw="null"]',
          message:
            "Do not compare against null with assert.equal: a failure prints the whole value (a DOM element is the page). Use assert.ok(value === null) or assert.ok(value !== null).",
        },
      ],
    },
  },
]);

export default eslintConfig;
