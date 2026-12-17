import { z } from "zod";
import { db } from "@/lib/db";
import { authed, notFound, parseBody } from "@/lib/api";
import { ContactInput } from "@/lib/contacts";
import { addDoNotContact } from "@/lib/outreach/compliance";

const Patch = ContactInput.partial().extend({
  status: z.enum(["NEW", "QUEUED", "CONTACTED", "REPLIED", "INTERESTED", "INTERVIEW", "REFERRAL", "REJECTED", "DO_NOT_CONTACT"]).optional(),
});

export const GET = authed<{ id: string }>(async ({ user, params }) => {
  const c = await db.contact.findFirst({
    where: { id: params.id, userId: user.id },
    include: {
      company: true,
      messages: { orderBy: { createdAt: "asc" } },
      campaignContacts: { include: { campaign: { select: { id: true, name: true, status: true } } } },
    },
  });
  return c ?? notFound("Contact");
});

export const PATCH = authed<{ id: string }>(async ({ req, user, params }) => {
  const body = await parseBody(req, Patch);
  const c = await db.contact.findFirst({ where: { id: params.id, userId: user.id } });
  if (!c) notFound("Contact");
  const { companyName: _n, companyDomain: _d, ...rest } = body;
  void _n;
  void _d;
  if (body.status === "DO_NOT_CONTACT" && c.email) await addDoNotContact(user.id, c.email, "Marked by user");
  return db.contact.update({ where: { id: c.id }, data: rest });
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  const res = await db.contact.deleteMany({ where: { id: params.id, userId: user.id } });
  if (!res.count) notFound("Contact");
  return { ok: true };
});
