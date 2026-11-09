// Postgres refuses U+0000 in text, and a lone surrogate cannot be encoded as UTF-8 (the driver
// would turn it into U+FFFD, silently changing what was sent). The JSON files take both. So any
// text that reaches the server from outside is checked for them first, and a request that has
// one is a 400 on every store, not a 500 on one.
const UNSTORABLE = /\u0000|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

export function isStorableText(text: string): boolean {
  return !UNSTORABLE.test(text);
}

/** True when every string in `value` (and every key of every object) is storable. */
export function allTextStorable(value: unknown): boolean {
  if (typeof value === "string") return isStorableText(value);
  if (Array.isArray(value)) return value.every(allTextStorable);
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).every(([key, inner]) => isStorableText(key) && allTextStorable(inner));
  }
  return true;
}
