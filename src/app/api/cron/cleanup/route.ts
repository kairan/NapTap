import { cleanupRequest } from "@/backup/server/cleanup";

export const dynamic = "force-dynamic";
// The sweep stops by itself after 40 s and leaves the rest to the next run.
export const maxDuration = 60;

export const GET = cleanupRequest;
