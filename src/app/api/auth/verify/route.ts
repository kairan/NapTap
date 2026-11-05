import { verifyRoute } from "@/backup/server/verify-api";
import { StoreLive } from "@/backup/server/services";

export const POST = verifyRoute(StoreLive);
