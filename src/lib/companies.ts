import { z } from "zod";
import { db } from "./db";
import { normalizeDomain } from "./utils";

export const CompanyInput = z.object({
  name: z.string().trim().min(1).max(200),
  domain: z.string().trim().max(200).nullable().optional(),
  website: z.string().trim().max(500).nullable().optional(),
  careersUrl: z.string().trim().max(500).nullable().optional(),
  linkedinUrl: z.string().trim().max(500).nullable().optional(),
  industry: z.string().trim().max(120).nullable().optional(),
  size: z.string().trim().max(60).nullable().optional(),
  location: z.string().trim().max(160).nullable().optional(),
  description: z.string().max(4000).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  watchlisted: z.boolean().optional(),
  source: z.enum(["MANUAL", "CSV", "HUNTER", "WEBSITE", "AI_RESEARCH", "EXTENSION"]).optional(),
  sourceUrl: z.string().max(1000).nullable().optional(),
});

export async function upsertCompany(userId: string, input: z.infer<typeof CompanyInput>) {
  const domain = normalizeDomain(input.domain ?? input.website);
  const data = { ...input, domain, website: input.website ?? (domain ? `https://${domain}` : null) };
  if (domain) {
    return db.company.upsert({
      where: { userId_domain: { userId, domain } },
      create: { userId, ...data },
      update: Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null && v !== undefined && v !== "")),
    });
  }
  const existing = await db.company.findFirst({ where: { userId, name: { equals: input.name, mode: "insensitive" } } });
  if (existing) return db.company.update({ where: { id: existing.id }, data: { ...data, domain: undefined } });
  return db.company.create({ data: { userId, ...data } });
}

