import { counted } from "@/alerts/record";
import { StoreLive } from "@/server/services";
import { sendPush, vapidFromEnv } from "@/reminders/server/push";
import { reminderRoutes } from "@/reminders/server/reminders-api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = counted("cron.reminders", reminderRoutes(StoreLive, vapidFromEnv, sendPush).SEND);
