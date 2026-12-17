import { OAuth2Client } from "google-auth-library";
import { db } from "@/lib/db";
import { authed } from "@/lib/api";
import { decrypt } from "@/lib/crypto";

export const POST = authed(async ({ user }) => {
  const acct = await db.gmailAccount.findUnique({ where: { userId: user.id } });
  if (acct) {
    try {
      await new OAuth2Client().revokeToken(decrypt(acct.refreshTokenEnc));
    } catch {
      /* already revoked */
    }
    await db.gmailAccount.delete({ where: { id: acct.id } });
    // nothing can be sent without Gmail: pause running campaigns
    await db.campaign.updateMany({ where: { userId: user.id, status: "ACTIVE" }, data: { status: "PAUSED" } });
    await db.emailMessage.updateMany({ where: { userId: user.id, status: "SCHEDULED" }, data: { status: "APPROVED", scheduledFor: null } });
  }
  return { ok: true };
});
