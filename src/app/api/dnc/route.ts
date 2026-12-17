import { z } from "zod";
import { db } from "@/lib/db";
import { authed, HttpError, parseBody } from "@/lib/api";
import { addDoNotContact } from "@/lib/outreach/compliance";

export const GET = authed(async ({ user }) => db.doNotContact.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }));

export const POST = authed(async ({ req, user }) => {
  const { value, reason } = await parseBody(req, z.object({ value: z.string().trim().min(3).max(254), reason: z.string().max(200).optional() }));
  try {
    await addDoNotContact(user.id, value, reason);
  } catch (e) {
    throw new HttpError(400, (e as Error).message);
  }
  return { ok: true };
});
