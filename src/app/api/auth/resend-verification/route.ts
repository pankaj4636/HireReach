import { authed } from "@/lib/api";
import { limitUser } from "@/lib/ratelimit";
import { sendVerificationEmail } from "@/lib/tokens";

export const POST = authed(async ({ user }) => {
  if (user.emailVerifiedAt) return { ok: true, alreadyVerified: true };
  await limitUser(user.id, "passwordReset");
  await sendVerificationEmail(user);
  return { ok: true };
});
