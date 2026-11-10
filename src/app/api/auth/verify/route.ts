import { verifyRoute } from "@/server/verify-api";
import { StoreLive } from "@/server/services";

export const POST = verifyRoute(StoreLive);
