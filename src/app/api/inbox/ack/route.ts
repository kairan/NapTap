import { counted } from "@/alerts/record";
import { ackInboxRequest } from "@/inbox/server/inbox-api";

export const POST = counted("inbox.ack", ackInboxRequest);
