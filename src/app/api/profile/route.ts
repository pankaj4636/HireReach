import { z } from "zod";
import { db } from "@/lib/db";
import { authed, parseBody } from "@/lib/api";

const list = z.array(z.string().trim().min(1)).max(100);
const Body = z.object({
  fullName: z.string().max(120).nullable().optional(),
  headline: z.string().max(200).nullable().optional(),
  summary: z.string().max(3000).nullable().optional(),
  location: z.string().max(120).nullable().optional(),
  phone: z.string().max(40).nullable().optional(),
  links: z.array(z.object({ label: z.string(), url: z.string().url() })).max(20).optional(),
  skills: list.optional(),
  achievements: list.optional(),
  targetRoles: list.optional(),
  preferredLocations: list.optional(),
  industries: list.optional(),
  jobTypes: list.optional(),
  education: z.array(z.record(z.string(), z.unknown())).max(20).optional(),
  experience: z.array(z.record(z.string(), z.unknown())).max(30).optional(),
  projects: z.array(z.record(z.string(), z.unknown())).max(30).optional(),
});

export const GET = authed(async ({ user }) => db.candidateProfile.findUnique({ where: { userId: user.id } }));

export const PUT = authed(async ({ req, user }) => {
  const body = await parseBody(req, Body);
  const data = body as never;
  return db.candidateProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...(body as object) }, update: data });
});
