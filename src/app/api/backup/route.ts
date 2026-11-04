import { counted } from "@/alerts/record";
import { getBackupRequest, putBackupRequest } from "@/backup/server/backup-api";

export const GET = counted("backup.get", getBackupRequest);
export const PUT = counted("backup.put", putBackupRequest);
