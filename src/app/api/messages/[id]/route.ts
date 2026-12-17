import { z } from "zod";
import { db } from "@/lib/db";
import { authed, HttpError, notFound, parseBody } from "@/lib/api";

const Patch = z.object({
  subject: z.string().trim().min(1).max(300).optional(),
  bodyText: z.string().trim().min(1).max(20000).optional(),
  attachResume: z.boolean().optional(),
  scheduledFor: z.coerce.date().nullable().optional(),
});

const EDITABLE = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED", "FAILED"];

export const PATCH = authed<{ id: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, Patch);
  const m = await db.emailMessage.findFirst({ where: { id: params.id, userId: user.id } });
  if (!m) notFound("Message");
  if (!EDITABLE.includes(m.status)) throw new HttpError(400, "This email can no longer be edited");
  // any content edit sends an approved/scheduled email back for re-approval
  const contentChanged = (body.subject && body.subject !== m.subject) || (body.bodyText && body.bodyText !== m.bodyText);
  return db.emailMessage.update({
    where: { id: m.id },
    data: {
      ...body,
      groundingWarnings: contentChanged ? [] : undefined,
      status: contentChanged && ["APPROVED", "SCHEDULED", "FAILED"].includes(m.status) ? "PENDING_APPROVAL" : body.scheduledFor ? "SCHEDULED" : undefined,
      scheduledFor: contentChanged ? null : body.scheduledFor,
      error: null,
    },
  });
});

/** Cancel (never hard-delete) so the communication history stays complete. */
export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  const m = await db.emailMessage.findFirst({ where: { id: params.id, userId: user.id } });
  if (!m) notFound("Message");
  if (!EDITABLE.includes(m.status)) throw new HttpError(400, "Sent emails can't be cancelled");
  await db.emailMessage.update({ where: { id: m.id }, data: { status: "CANCELLED" } });
  if (m.campaignContactId && m.kind === "INITIAL")
    await db.campaignContact.update({ where: { id: m.campaignContactId }, data: { status: "PENDING" } });
  return { ok: true };
});
