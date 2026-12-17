import { db } from "../db";
import { HttpError } from "../api";
import { generateEmail, type EmailType, type Tone, EMAIL_TYPES, TONES } from "../ai/email";
import { isDoNotContact } from "./compliance";

export async function composeForContact(
  userId: string,
  o: { contactId: string; emailType?: string; tone?: string; targetRole?: string; instructions?: string; attachResume?: boolean },
) {
  const contact = await db.contact.findFirst({ where: { id: o.contactId, userId }, include: { company: true } });
  if (!contact) throw new HttpError(404, "Contact not found");
  if (!contact.email) throw new HttpError(400, "This contact has no email address");
  const dnc = await isDoNotContact(userId, contact.email);
  if (dnc) throw new HttpError(400, dnc);
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { profile: true } });
  const resume = o.attachResume !== false ? await db.resume.findFirst({ where: { userId, isPrimary: true } }) : null;
  const emailType = (o.emailType && o.emailType in EMAIL_TYPES ? o.emailType : "internship_inquiry") as EmailType;
  const tone = (o.tone && o.tone in TONES ? o.tone : "professional") as Tone;

  const draft = await generateEmail({
    profile: user.profile,
    senderName: user.name ?? user.email,
    signature: user.signature,
    contact,
    company: contact.company,
    targetRole: o.targetRole ?? user.profile?.targetRoles[0],
    emailType,
    tone,
    customInstructions: o.instructions,
    attachResume: Boolean(resume),
  });
  return db.emailMessage.create({
    data: {
      userId,
      contactId: contact.id,
      kind: "INITIAL",
      status: "PENDING_APPROVAL",
      subject: draft.subject,
      bodyText: draft.body,
      toEmail: contact.email,
      attachResume: Boolean(resume),
      resumeId: resume?.id,
      aiGenerated: true,
      groundingWarnings: draft.groundingWarnings,
    },
  });
}
