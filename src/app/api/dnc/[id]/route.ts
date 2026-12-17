import { db } from "@/lib/db";
import { authed } from "@/lib/api";

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await db.doNotContact.deleteMany({ where: { id: params.id, userId: user.id } });
  return { ok: true };
});
