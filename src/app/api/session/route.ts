import { counted } from "@/alerts/record";
import { sessionRequest } from "@/backup/server/session-api";

export const GET = counted("session.get", sessionRequest);
