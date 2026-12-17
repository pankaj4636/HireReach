import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/ui";
import { OpportunitiesClient } from "./opportunities-client";

export const metadata = { title: "Opportunities" };

export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<{ company?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [saved, profile] = await Promise.all([
    db.opportunity.findMany({ where: { userId: user.id, status: { not: "archived" } }, orderBy: [{ matchScore: "desc" }, { createdAt: "desc" }] }),
    db.candidateProfile.findUnique({ where: { userId: user.id } }),
  ]);
  return (
    <>
      <PageHeader title="Opportunities" description="Live internships and jobs that match your skills, with links to the original postings." />
      <OpportunitiesClient
        aiEnabled={env.anthropicConfigured}
        defaults={{ role: profile?.targetRoles[0] ?? "", location: profile?.preferredLocations[0] ?? "", company: sp.company ?? "" }}
        saved={saved.map((o) => ({ id: o.id, title: o.title, companyName: o.companyName, url: o.url, location: o.location, type: o.type, matchScore: o.matchScore, matchedSkills: o.matchedSkills, status: o.status, companyId: o.companyId }))}
      />
    </>
  );
}
