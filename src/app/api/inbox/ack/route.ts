import { counted } from "@/alerts/record";
import { ServerLive } from "@/server/services";
import { inboxRoutes } from "@/inbox/server/inbox-api";

export const POST = counted("inbox.ack", inboxRoutes(ServerLive).ACK);
