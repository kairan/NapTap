import { cloudBackupEnabled } from "../backup/flag.ts";

// The assistant inbox is optional and off by default (ADR 0002). Build with
// NEXT_PUBLIC_ASSISTANT_INBOX=1 to turn on the assistant key, /api/inbox and the phone's
// pull. It needs NEXT_PUBLIC_CLOUD_BACKUP=1 too: with no account there is nowhere to hang
// a key, and with no linked phone nothing would apply. With either off, NapTap behaves as
// it did before.
export function assistantInboxEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ASSISTANT_INBOX === "1" && cloudBackupEnabled();
}
