import { counted } from "@/alerts/record";
import { StoreLive } from "@/server/services";
import { sendPush, vapidFromEnv } from "@/reminders/server/push";
import { reminderRoutes } from "@/reminders/server/reminders-api";

const reminders = reminderRoutes(StoreLive, vapidFromEnv, sendPush);

export const PUT = counted("reminders.put", reminders.PUT);
export const DELETE = counted("reminders.delete", reminders.DELETE);
