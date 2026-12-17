import { z } from "zod";
import { db } from "@/lib/db";
import { authed, parseBody } from "@/lib/api";
import { matchScore } from "@/lib/matching";
import { normalizeDomain } from "@/lib/utils";

const OpportunityInput = z.object({
  title: z.string().trim().min(1).max(300),
  companyName: z.string().trim().max(200).nullable().optional(),
  companyId: z.string().nullable().optional(),
  url: z.string().trim().url().max(1000).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  type: z.string().max(60).nullable().optional(),
  description: z.string().max(10000).nullable().optional(),
  source: z.string().max(100).nullable().optional(),
});

export const GET = authed(async ({ user }) =>
  db.opportunity.findMany({ where: { userId: user.id }, include: { company: { select: { id: true, name: true } } }, orderBy: [{ matchScore: "desc" }, { createdAt: "desc" }] }),
);

export const POST = authed(async ({ req, user }) => {
  const o = await parseBody(req, OpportunityInput);
  const profile = await db.candidateProfile.findUnique({ where: { userId: user.id } });
  const m = matchScore(profile?.skills ?? [], `${o.title} ${o.description ?? ""}`);
  let companyId = o.companyId ?? null;
  if (!companyId && o.companyName) {
    const domain = o.url ? normalizeDomain(o.url) : null;
    const byName = await db.company.findFirst({ where: { userId: user.id, name: { equals: o.companyName, mode: "insensitive" } } });
    companyId = byName?.id ?? (domain ? (await db.company.findFirst({ where: { userId: user.id, domain } }))?.id ?? null : null);
  }
  const data = { ...o, companyId, matchScore: m.score, matchedSkills: m.matched };
  if (o.url) return db.opportunity.upsert({ where: { userId_url: { userId: user.id, url: o.url } }, create: { userId: user.id, ...data }, update: data });
  return db.opportunity.create({ data: { userId: user.id, ...data } });
});
