import { db } from "@/lib/db";
import { authed, notFound } from "@/lib/api";

export const POST = authed<{ id: string }>(async ({ user, params }) => {
  const r = await db.resume.findFirst({ where: { id: params.id, userId: user.id } });
  if (!r) notFound("Resume");
  await db.$transaction([
    db.resume.updateMany({ where: { userId: user.id }, data: { isPrimary: false } }),
    db.resume.update({ where: { id: r.id }, data: { isPrimary: true } }),
  ]);
  return { ok: true };
});
