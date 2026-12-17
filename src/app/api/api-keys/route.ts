import { z } from "zod";
import { db } from "@/lib/db";
import { authed, parseBody } from "@/lib/api";
import { generateApiKey } from "@/lib/auth";

export const GET = authed(async ({ user }) =>
  db.apiKey.findMany({ where: { userId: user.id }, select: { id: true, name: true, prefix: true, lastUsedAt: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
);

export const POST = authed(async ({ req, user }) => {
  const { name } = await parseBody(req, z.object({ name: z.string().trim().min(1).max(60).default("Chrome extension") }));
  const k = generateApiKey();
  await db.apiKey.create({ data: { userId: user.id, name, prefix: k.prefix, keyHash: k.hash } });
  return { key: k.raw }; // shown once
});
