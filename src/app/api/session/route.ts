import { counted } from "@/alerts/record";
import { sessionRoute } from "@/backup/server/session-api";
import { ServerLive } from "@/backup/server/services";

export const GET = counted("session.get", sessionRoute(ServerLive));
