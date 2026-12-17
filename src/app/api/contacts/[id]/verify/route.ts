import { db } from "@/lib/db";
import { limitUser } from "@/lib/ratelimit";
import { authed, HttpError, notFound } from "@/lib/api";
import * as hunter from "@/lib/discovery/hunter";
import { hasMx } from "@/lib/discovery/website";
import { emailDomain } from "@/lib/utils";

/** Verify deliverability via Hunter's verifier (SMTP-level) or, without a key, a domain MX check. */
export const POST = authed<{ id: string }>(async ({ user, params }) => {
  await limitUser(user.id, "discovery");
  const c = await db.contact.findFirst({ where: { id: params.id, userId: user.id } });
  if (!c) notFound("Contact");
  if (!c.email) throw new HttpError(400, "Contact has no email");
  const key = hunter.hunterKeyFor(user);
  const mx = await hasMx(emailDomain(c.email));
  if (key) {
    const r = await hunter.emailVerifier(key, c.email);
    return db.contact.update({
      where: { id: c.id },
      data: { emailStatus: hunter.mapHunterStatus(r.status), verificationScore: r.score, verifiedAt: new Date(), mxValid: r.mx_records },
    });
  }
  return db.contact.update({
    where: { id: c.id },
    data: { mxValid: mx, emailStatus: mx ? c.emailStatus : "INVALID", verifiedAt: new Date() },
  });
});
