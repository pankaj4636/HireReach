import { db } from "@/lib/db";
import { authed, notFound } from "@/lib/api";

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  const r = await db.resume.findFirst({ where: { id: params.id, userId: user.id } });
  if (!r) notFound("Resume");
  await db.resume.delete({ where: { id: r.id } });
  if (r.isPrimary) {
    const next = await db.resume.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
    if (next) await db.resume.update({ where: { id: next.id }, data: { isPrimary: true } });
  }
  return { ok: true };
});
