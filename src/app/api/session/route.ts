import { counted } from "@/alerts/record";
import { sessionRoute } from "@/server/session-api";
import { ServerLive } from "@/server/services";

export const GET = counted("session.get", sessionRoute(ServerLive));
