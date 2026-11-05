import { cleanupRoute } from "@/backup/server/cleanup";
import { StoreLive } from "@/backup/server/services";

export const dynamic = "force-dynamic";
// The sweep stops by itself after 40 s and leaves the rest to the next run.
export const maxDuration = 60;

export const GET = cleanupRoute(StoreLive);
