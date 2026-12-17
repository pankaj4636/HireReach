import { db } from "@/lib/db";
import { authed, HttpError, notFound } from "@/lib/api";
import { createGmailDraft } from "@/lib/google";
import { resumeAttachment } from "@/lib/storage";

/** Save this email into the user's Gmail Drafts folder. */
export const POST = authed<{ id: string }>(async ({ user, params }) => {
  const m = await db.emailMessage.findFirst({ where: { id: params.id, userId: user.id }, include: { contact: true, thread: true } });
  if (!m) notFound("Message");
  const to = m.toEmail ?? m.contact?.email;
  if (!to) throw new HttpError(400, "No recipient");
  let attachment = null;
  if (m.attachResume && m.resumeId) {
    const r = await db.resume.findFirst({ where: { id: m.resumeId, userId: user.id } });
    if (r) attachment = await resumeAttachment(r);
  }
  const id = await createGmailDraft(user.id, { to, fromName: user.name, subject: m.subject, text: m.bodyText, attachment }, m.thread?.gmailThreadId);
  return { gmailDraftId: id };
});
