import { z } from "zod";
import { db } from "@/lib/db";
import { authed, HttpError, notFound, parseBody } from "@/lib/api";
import { sendMessageNow } from "@/lib/outreach/engine";

const Body = z.object({ body: z.string().trim().min(1).max(20000), attachResume: z.boolean().default(false) });

/** Reply inside an existing conversation. Pressing Send is the user's explicit approval. */
export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  const b = await parseBody(req, Body);
  if (/\bTODO:/i.test(b.body)) throw new HttpError(400, "Fill in the TODO lines before sending.");
  const t = await db.emailThread.findFirst({
    where: { id: params.id, userId: user.id },
    include: { contact: true, messages: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!t) notFound("Conversation");
  const last = t.messages[0];
  const to = last?.direction === "INBOUND" ? last.fromEmail : (t.contact?.email ?? last?.toEmail);
  if (!to) throw new HttpError(400, "No recipient address on this conversation");
  const resume = b.attachResume ? await db.resume.findFirst({ where: { userId: user.id, isPrimary: true } }) : null;
  const msg = await db.emailMessage.create({
    data: {
      userId: user.id,
      contactId: t.contactId,
      threadId: t.id,
      kind: "REPLY",
      status: "APPROVED",
      subject: t.subject.startsWith("Re:") ? t.subject : `Re: ${t.subject}`,
      bodyText: b.body,
      toEmail: to,
      attachResume: Boolean(resume),
      resumeId: resume?.id,
    },
  });
  await db.emailThread.update({ where: { id: t.id }, data: { unread: false } });
  return sendMessageNow(user.id, msg.id);
});
