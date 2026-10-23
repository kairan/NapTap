import { cloudBackupEnabled } from "@/backup/flag";
import { currentAccount } from "@/backup/server/session";

export async function GET() {
  if (!cloudBackupEnabled()) return new Response(null, { status: 404 });
  const account = await currentAccount();
  const body = account
    ? { signedIn: true, accountId: account.id, email: account.email }
    : { signedIn: false };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
