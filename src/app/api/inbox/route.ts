import { counted } from "@/alerts/record";
import { getInboxRequest, postInboxRequest } from "@/inbox/server/inbox-api";

export const GET = counted("inbox.get", getInboxRequest);
export const POST = counted("inbox.post", postInboxRequest);
