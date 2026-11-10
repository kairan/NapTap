import { isIPv4, isIPv6 } from "node:net";

/** What every request without a usable address shares, so the per-network limit still applies. */
export const UNKNOWN_NETWORK = "unknown";

// Vercel sets the first two itself and replaces whatever the client sent. `x-forwarded-for` is
// the standard fallback (a proxy in front of a self-hosted copy). A header the platform does not
// own can be written by the caller, so the entry used is the last one: the address the nearest
// proxy saw, not the ones the client put in front of it.
const HEADERS = ["x-vercel-forwarded-for", "x-real-ip", "x-forwarded-for"];

/**
 * The network a request comes from, as the key its sign-in limit counts: the IPv4 address, or
 * the /64 of an IPv6 address (one subscriber holds the whole range, so counting single addresses
 * would be no limit at all). `UNKNOWN_NETWORK` when no header holds an address.
 */
export function clientIpBucket(read: (name: string) => string | null): string {
  for (const name of HEADERS) {
    const entries = read(name)?.split(",") ?? [];
    const last = entries[entries.length - 1]?.trim();
    const bucket = last ? bucketOf(last) : null;
    if (bucket) return bucket;
  }
  return UNKNOWN_NETWORK;
}

function bucketOf(address: string): string | null {
  if (isIPv4(address)) return address;
  if (!isIPv6(address)) return null;
  const hextets = expandIPv6(address.toLowerCase());
  // ::ffff:a.b.c.d is an IPv4 client reaching a dual-stack server.
  if (hextets.slice(0, 5).every((hextet) => hextet === 0) && hextets[5] === 0xffff) {
    return [hextets[6] >> 8, hextets[6] & 0xff, hextets[7] >> 8, hextets[7] & 0xff].join(".");
  }
  return `${hextets.slice(0, 4).map((hextet) => hextet.toString(16)).join(":")}::/64`;
}

function expandIPv6(address: string): number[] {
  let text = address;
  const tail = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const [a, b, c, d] = tail[1].split(".").map(Number);
    text = `${text.slice(0, -tail[1].length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, rest] = text.split("::");
  const front = head ? head.split(":") : [];
  const back = rest ? rest.split(":") : [];
  const gap = text.includes("::") ? 8 - front.length - back.length : 0;
  return [...front, ...Array<string>(gap).fill("0"), ...back].map((hextet) => parseInt(hextet, 16));
}
