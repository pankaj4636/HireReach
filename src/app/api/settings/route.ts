import { z } from "zod";
import { db } from "@/lib/db";
import { authed, parseBody } from "@/lib/api";
import { encrypt } from "@/lib/crypto";
import { deleteResumeFiles } from "@/lib/storage";

const Body = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  signature: z.string().max(1000).nullable().optional(),
  timezone: z.string().refine((tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown timezone").optional(),
  dailySendLimit: z.number().int().min(1).max(150).optional(),
  hunterApiKey: z.string().trim().max(200).nullable().optional(),
  onboarded: z.boolean().optional(),
});

export const PATCH = authed(async ({ req, user }) => {
  const { hunterApiKey, onboarded, ...rest } = await parseBody(req, Body);
  await db.user.update({
    where: { id: user.id },
    data: {
      ...rest,
      hunterApiKeyEnc: hunterApiKey === undefined ? undefined : hunterApiKey ? encrypt(hunterApiKey) : null,
      onboardedAt: onboarded ? new Date() : undefined,
    },
  });
  return { ok: true };
});

export const DELETE = authed(async ({ user }) => {
  // full account + data deletion (cascades)
  const files = await db.resume.findMany({ where: { userId: user.id }, select: { storageKey: true } });
  await db.user.delete({ where: { id: user.id } });
  await deleteResumeFiles(files);
  return { ok: true };
});
