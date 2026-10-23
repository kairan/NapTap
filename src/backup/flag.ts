// Cloud backup is optional and off by default (ADR 0001). Build with
// NEXT_PUBLIC_CLOUD_BACKUP=1 to turn on the sign-in, the backup API and the
// Conta status. With it off, NapTap behaves exactly as it did before.
export function cloudBackupEnabled(): boolean {
  return process.env.NEXT_PUBLIC_CLOUD_BACKUP === "1";
}
