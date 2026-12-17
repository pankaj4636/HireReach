import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { hunterKeyFor } from "@/lib/discovery/hunter";
import { PageHeader } from "@/components/ui";
import { DiscoverClient } from "./discover-client";

export const metadata = { title: "Discover" };

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<{ domain?: string }> }) {
  const user = await requireUser();
  const profile = await db.candidateProfile.findUnique({ where: { userId: user.id } });
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Discover" description="Find companies and the recruiters behind them. Every result shows where it came from." />
      <DiscoverClient
        aiEnabled={env.anthropicConfigured}
        hunterEnabled={Boolean(hunterKeyFor(user))}
        defaultRole={profile?.targetRoles[0] ?? ""}
        defaultLocation={profile?.preferredLocations[0] ?? ""}
        defaultIndustry={profile?.industries[0] ?? ""}
        initialDomain={sp.domain ?? ""}
      />
    </>
  );
}
