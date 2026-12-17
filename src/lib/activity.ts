import type { Prisma } from "@prisma/client";
import { db } from "./db";

export async function logActivity(
  userId: string,
  type: string,
  message: string,
  opts: { contactId?: string | null; meta?: Prisma.InputJsonValue } = {},
) {
  await db.activity.create({
    data: { userId, type, message, contactId: opts.contactId ?? null, meta: opts.meta },
  });
}
