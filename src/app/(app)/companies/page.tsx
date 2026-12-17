import Link from "next/link";
import { Building2, Star } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, EmptyState, PageHeader, Table, Td, Th, Badge } from "@/components/ui";
import { SourceBadge } from "@/components/status";
import { AddCompanyButton, CompanyFilters } from "./companies-client";

export const metadata = { title: "Companies" };

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ q?: string; watchlist?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const companies = await db.company.findMany({
    where: {
      userId: user.id,
      watchlisted: sp.watchlist === "1" ? true : undefined,
      OR: sp.q ? [{ name: { contains: sp.q, mode: "insensitive" } }, { domain: { contains: sp.q, mode: "insensitive" } }, { industry: { contains: sp.q, mode: "insensitive" } }] : undefined,
    },
    include: { _count: { select: { contacts: true, opportunities: true } } },
    orderBy: [{ watchlisted: "desc" }, { updatedAt: "desc" }],
    take: 500,
  });
  return (
    <>
      <PageHeader title="Companies" description="Your watchlist and every company you've researched or saved." actions={<AddCompanyButton />} />
      <CompanyFilters q={sp.q ?? ""} watchlist={sp.watchlist === "1"} />
      <Card>
        {companies.length === 0 ? (
          <EmptyState icon={<Building2 className="h-5 w-5" />} title="No companies yet" description="Discover companies hiring for your target role, or add one manually." action={<Link href="/discover" className="text-sm font-medium text-brand-600">Discover companies →</Link>} />
        ) : (
          <Table>
            <thead>
              <tr><Th>Company</Th><Th>Industry</Th><Th>Location</Th><Th>Contacts</Th><Th>Research</Th><Th>Source</Th></tr>
            </thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.id} className="hover:bg-panel-2/60">
                  <Td>
                    <Link href={`/companies/${c.id}`} className="flex items-center gap-3">
                      <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-panel-2 text-xs font-semibold">{c.name[0]?.toUpperCase()}</span>
                      <span>
                        <span className="flex items-center gap-1.5 font-medium">{c.name}{c.watchlisted && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}</span>
                        <span className="text-xs text-muted">{c.domain ?? "—"}</span>
                      </span>
                    </Link>
                  </Td>
                  <Td className="text-muted">{c.industry ?? "—"}</Td>
                  <Td className="text-muted">{c.location ?? "—"}</Td>
                  <Td>{c._count.contacts}</Td>
                  <Td>{c.researchedAt ? <Badge tone="green">Researched</Badge> : <Badge>Not yet</Badge>}</Td>
                  <Td><SourceBadge value={c.source} /></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
