import { z } from "zod";
import { db } from "@/lib/db";
import { authed, notFound, parseBody } from "@/lib/api";

const Patch = z.object({
  unread: z.boolean().optional(),
  status: z.enum(["open", "closed"]).optional(),
  category: z.enum(["INTERESTED", "INTERVIEW", "REFERRAL", "NEEDS_INFO", "REJECTED", "OUT_OF_OFFICE", "UNSUBSCRIBE", "BOUNCE", "OTHER"]).nullable().optional(),
});

const STATUS: Record<string, "INTERESTED" | "INTERVIEW" | "REFERRAL" | "REPLIED" | "REJECTED"> = {
  INTERESTED: "INTERESTED",
  INTERVIEW: "INTERVIEW",
  REFERRAL: "REFERRAL",
  NEEDS_INFO: "REPLIED",
  REJECTED: "REJECTED",
  OTHER: "REPLIED",
};

export const GET = authed<{ id: string }>(async ({ user, params }) => {
  const t = await db.emailThread.findFirst({
    where: { id: params.id, userId: user.id },
    include: { contact: { include: { company: true } }, messages: { where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "asc" } } },
  });
  if (!t) notFound("Conversation");
  if (t.unread) await db.emailThread.update({ where: { id: t.id }, data: { unread: false } });
  return t;
});

export const PATCH = authed<{ id: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, Patch);
  const t = await db.emailThread.findFirst({ where: { id: params.id, userId: user.id } });
  if (!t) notFound("Conversation");
  const updated = await db.emailThread.update({ where: { id: t.id }, data: { ...body, categoryReason: body.category ? "Set manually" : undefined } });
  // manual re-classification keeps the CRM status in sync
  if (body.category && t.contactId && STATUS[body.category])
    await db.contact.update({ where: { id: t.contactId }, data: { status: STATUS[body.category] } });
  return updated;
});
