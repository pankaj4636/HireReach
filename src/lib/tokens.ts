import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { env } from "./env";
import { sendSystemEmail } from "./mailer";

type Kind = "verify_email" | "reset_password";
const TTL: Record<Kind, number> = { verify_email: 48 * 3600_000, reset_password: 3600_000 };

export async function issueToken(userId: string, kind: Kind) {
  await db.authToken.deleteMany({ where: { userId, kind, usedAt: null } });
  const raw = randomToken(32);
  await db.authToken.create({ data: { userId, kind, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + TTL[kind]) } });
  return raw;
}

/** Validates and consumes a token. Returns the user id or null. */
export async function consumeToken(raw: string, kind: Kind): Promise<string | null> {
  const t = await db.authToken.findUnique({ where: { tokenHash: sha256(raw) } });
  if (!t || t.kind !== kind || t.usedAt || t.expiresAt < new Date()) return null;
  const res = await db.authToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
  return res.count ? t.userId : null;
}

export async function sendVerificationEmail(user: { id: string; email: string; name: string | null }) {
  const token = await issueToken(user.id, "verify_email");
  const link = `${env.appUrl}/api/auth/verify?token=${token}`;
  await sendSystemEmail(
    user.email,
    "Confirm your HireReach email",
    `Hi ${user.name?.split(" ")[0] ?? "there"},\n\nConfirm your email address to start sending outreach:\n${link}\n\nThis link expires in 48 hours. If you didn't create a HireReach account, ignore this email.`,
  );
}

export async function sendPasswordResetEmail(user: { id: string; email: string; name: string | null }) {
  const token = await issueToken(user.id, "reset_password");
  const link = `${env.appUrl}/reset-password?token=${token}`;
  await sendSystemEmail(
    user.email,
    "Reset your HireReach password",
    `Hi ${user.name?.split(" ")[0] ?? "there"},\n\nReset your password here:\n${link}\n\nThis link expires in 1 hour. If you didn't ask for this, you can ignore this email.`,
  );
}
