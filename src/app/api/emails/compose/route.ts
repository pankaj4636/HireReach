import { z } from "zod";
import { db } from "@/lib/db";
import { limitUser } from "@/lib/ratelimit";
import { authed, HttpError, parseBody } from "@/lib/api";
import { composeForContact } from "@/lib/outreach/compose";
import { isDoNotContact } from "@/lib/outreach/compliance";

export const maxDuration = 120;

const Body = z.object({
  contactId: z.string(),
  emailType: z.string().default("internship_inquiry"),
  tone: z.string().default("professional"),
  targetRole: z.string().optional(),
  instructions: z.string().max(2000).optional(),
  attachResume: z.boolean().default(true),
  // manual compose (no AI)
  subject: z.string().max(300).optional(),
  bodyText: z.string().max(20000).optional(),
});

/** One-off email for a single contact (outside a campaign). AI-generated or manual; saved for review. */
export const POST = authed(async ({ req, user }) => {
  await limitUser(user.id, "aiWrite");
  const b = await parseBody(req, Body);
  if (b.subject !== undefined || b.bodyText !== undefined) {
    const contact = await db.contact.findFirst({ where: { id: b.contactId, userId: user.id } });
    if (!contact?.email) throw new HttpError(400, "Contact has no email address");
    const dnc = await isDoNotContact(user.id, contact.email);
    if (dnc) throw new HttpError(400, dnc);
    const resume = b.attachResume ? await db.resume.findFirst({ where: { userId: user.id, isPrimary: true } }) : null;
    return db.emailMessage.create({
      data: {
        userId: user.id,
        contactId: contact.id,
        kind: "MANUAL",
        status: "PENDING_APPROVAL",
        subject: b.subject || "(no subject)",
        bodyText: b.bodyText || "",
        toEmail: contact.email,
        attachResume: Boolean(resume),
        resumeId: resume?.id,
      },
    });
  }
  return composeForContact(user.id, b);
});
