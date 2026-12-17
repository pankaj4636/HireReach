import { z } from "zod";
import { db } from "@/lib/db";
import { authed, notFound, parseBody } from "@/lib/api";

export const PATCH = authed<{ id: string }>(async ({ req, user, params }) => {
  const { status } = await parseBody(req, z.object({ status: z.enum(["saved", "applied", "archived"]) }));
  const o = await db.opportunity.findFirst({ where: { id: params.id, userId: user.id } });
  if (!o) notFound("Opportunity");
  return db.opportunity.update({ where: { id: o.id }, data: { status } });
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await db.opportunity.deleteMany({ where: { id: params.id, userId: user.id } });
  return { ok: true };
});
