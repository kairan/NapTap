import { RUNNING_VERSION } from "@/version/version.ts";

// Built into each deployment as a file, so asking costs no function call. It is outside /api
// because it belongs to no feature flag and reads nothing.
export const dynamic = "force-static";

export function GET() {
  return new Response(RUNNING_VERSION, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
