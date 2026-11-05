import { counted } from "@/alerts/record";
import { backupRoutes } from "@/backup/server/backup-api";
import { ServerLive } from "@/backup/server/services";

const backup = backupRoutes(ServerLive);

export const GET = counted("backup.get", backup.GET);
export const PUT = counted("backup.put", backup.PUT);
