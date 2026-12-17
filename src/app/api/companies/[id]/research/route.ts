import { db } from "@/lib/db";
import { limitUser } from "@/lib/ratelimit";
import { authed, notFound } from "@/lib/api";
import { researchCompany } from "@/lib/ai/research";
import { crawlCompanySite } from "@/lib/discovery/website";
import { normalizeDomain } from "@/lib/utils";
import { logActivity } from "@/lib/activity";

export const maxDuration = 300;

export const POST = authed<{ id: string }>(async ({ user, params }) => {
  await limitUser(user.id, "aiResearch");
  const c = await db.company.findFirst({ where: { id: params.id, userId: user.id } });
  if (!c) notFound("Company");
  const profile = await db.candidateProfile.findUnique({ where: { userId: user.id } });
  const research = await researchCompany(c.name, c.domain, profile?.targetRoles[0]);
  const domain = c.domain ?? normalizeDomain(research.website);
  let careersUrl = c.careersUrl ?? research.careersUrl;
  if (!careersUrl && domain) careersUrl = (await crawlCompanySite(domain).catch(() => null))?.careersUrl ?? null;

  const updated = await db.company.update({
    where: { id: c.id },
    data: {
      research: research as object,
      researchedAt: new Date(),
      description: c.description ?? research.summary,
      industry: c.industry ?? research.industry,
      size: c.size ?? research.size,
      location: c.location ?? research.headquarters,
      website: c.website ?? research.website,
      careersUrl,
      domain: c.domain ?? (domain && !(await db.company.findFirst({ where: { userId: user.id, domain } })) ? domain : undefined),
    },
  });
  await logActivity(user.id, "company.researched", `Researched ${c.name}`);
  return updated;
});
