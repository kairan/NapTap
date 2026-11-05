import { counted } from "@/alerts/record";
import { ServerLive } from "@/backup/server/services";
import { inboxRoutes } from "@/inbox/server/inbox-api";

const inbox = inboxRoutes(ServerLive);

export const GET = counted("inbox.get", inbox.GET);
export const POST = counted("inbox.post", inbox.POST);
