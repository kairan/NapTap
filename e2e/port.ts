/**
 * A port from the environment, or `fallback` when the variable is unset or empty. Anything else
 * that is not a port fails here, at config load: a 0 or NaN would have Playwright poll a server
 * that never answers until its 180 s timeout.
 */
export function portFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name}=${JSON.stringify(raw)} is not a port (1-65535)`);
  }
  return port;
}
