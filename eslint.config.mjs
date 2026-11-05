import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import naptap from "./eslint-rules/index.mjs";

// no-restricted-syntax takes one list per file, and a later block that matches the same files
// replaces an earlier block's list rather than adding to it. Selectors every source file shares
// are named here and spread into each block's list.
// `.replace("{a}", x).replace("{b}", y)` finds `{b}` inside a parent-typed name from the first
// pass, and a string replacement reads `$&` or `$'` as a pattern. fill() does one pass. The
// pattern is a {word} in a string, an escaped \{word\} in a regex (not a {1,3} quantifier),
// or any part of a template; a lone brace is not one.
const FILL_MESSAGE =
  "Fill {placeholders} in one pass: fill(template, { name, time }) from src/naptap/i18n.ts. A chain of .replace() finds a placeholder inside text a parent typed.";
const REPLACE = "CallExpression[callee.property.name=/^replace(All)?$/]";
const FILL_PLACEHOLDERS = [
  {
    selector: `${REPLACE}:matches([arguments.0.type="Literal"][arguments.0.value=/[{]\\w+[}]/], [arguments.0.regex.pattern=/\\\\[{]\\w+\\\\?[}]/])`,
    message: FILL_MESSAGE,
  },
  {
    selector: `${REPLACE} > TemplateLiteral.arguments:first-child > TemplateElement[value.raw=/[{]\\w+[}]/]`,
    message: FILL_MESSAGE,
  },
];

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
    // What the merge gate's e2e and Lighthouse steps leave in the checkout. The Playwright report
    // bundles minified trace-viewer scripts, and linting them failed the next check in that
    // checkout (the next layer's merge gate, the Stop hook).
    "playwright-report/**",
    "test-results/**",
    ".lighthouseci/**",
  ]),
  {
    // A variable built and never used is how a test ends up not checking what its name says.
    rules: { "@typescript-eslint/no-unused-vars": "error" },
  },
  {
    // Date.UTC reads the years 0 to 99 as 1900 to 1999, so an instant like 0026-10-24 is filed a
    // century off and no later check sees it. src/inbox/parse.ts is the exception: it checks the
    // year first and says so.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "Date",
          property: "UTC",
          message:
            "Date.UTC reads years 0 to 99 as 1900 to 1999. Validate the year first and disable this rule on the line, as src/inbox/parse.ts does.",
        },
      ],
    },
  },
  {
    files: ["src/inbox/parse.ts"],
    rules: { "no-restricted-properties": "off" },
  },
  {
    // Source files with no block of their own below. The blocks below repeat this selector,
    // because their list replaces this one.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: { "no-restricted-syntax": ["error", ...FILL_PLACEHOLDERS] },
  },
  {
    // A busy flag raised before an await and lowered after it stays raised when the call
    // rejects, and the button stays off. Lower it in a finally.
    files: ["src/**/*.{ts,tsx}"],
    plugins: { naptap },
    rules: { "naptap/settle-busy": "error" },
  },
  {
    // Warnings scroll past in `pnpm run lint` and sit there. The tree has none; keep it so.
    rules: {
      "react-hooks/exhaustive-deps": "error",
      "react-hooks/incompatible-library": "error",
      "react-hooks/unsupported-syntax": "error",
    },
  },
  {
    // Server code: a log line is where a sign-in link, token or address leaks, and a fetch
    // with no signal waits on a stalled host until the platform kills the function.
    files: ["src/**/server/**/*.{ts,tsx}", "src/app/api/**/*.ts"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-restricted-syntax": [
        "error",
        ...FILL_PLACEHOLDERS,
        {
          selector: 'CallExpression[callee.name="fetch"]:not(:has(ObjectExpression > Property[key.name="signal"]))',
          message:
            "Give server fetch a signal: fetch(url, { signal: AbortSignal.timeout(ms) }). A stalled host would hold the request until the platform kills it.",
        },
        {
          selector: 'CallExpression[callee.object.name="Effect"][callee.property.name="tryPromise"]',
          message:
            "Wrap a store or session call in Effect.promise, not Effect.tryPromise: a throw must stay a defect so the route fails as a 500 (ADR 0004), not join the typed errors.",
        },
        {
          selector: "Identifier[name=/^UnknownError$/]",
          message:
            "Do not handle UnknownError: it exists to answer a throw from a wrapped call, and a production throw (the JSON store, a lost connection) must reach Next as a 500 (ADR 0004).",
        },
      ],
    },
  },
  {
    // Math.round(x * 100) / 100 repairs an amount behind the caller's back. Refuse more than two
    // decimals with isStorableAmount (src/naptap/domain/amount.ts) instead.
    files: ["src/naptap/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...FILL_PLACEHOLDERS,
        {
          selector:
            'BinaryExpression[operator="/"][right.value=100][left.callee.object.name="Math"][left.callee.property.name="round"]',
          message:
            "Do not round an amount to two decimals: refuse one that has more (isStorableAmount in src/naptap/domain/amount.ts).",
        },
      ],
    },
  },
  {
    // commit(() => next) throws away the log commit just read (it keeps this tab's log when the
    // saved one is missing or damaged) and saves a state built from an older read. Build the
    // next log from the recipe's argument: commit((current) => ...). Server code has its own
    // no-restricted-syntax block, so it is left out here (a second block would replace it).
    files: ["src/backup/**/*.{ts,tsx}", "src/inbox/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}", "**/server/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...FILL_PLACEHOLDERS,
        {
          selector:
            'CallExpression:matches([callee.name="commit"], [callee.property.name="commit"]) > ArrowFunctionExpression[params.length=0]',
          message:
            "Build the next log from the state commit hands the recipe: commit((current) => ...). A recipe that ignores it can save over the log this tab shows.",
        },
      ],
    },
  },
  {
    // The migrate CLI prints its progress.
    files: ["src/backup/server/migrate.ts"],
    rules: { "no-console": "off" },
  },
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
