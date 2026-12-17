import { notFound } from "next/navigation";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { hunterKeyFor } from "@/lib/discovery/hunter";
import { Badge, Card, CardHeader, EmptyState, Table, Td, Th } from "@/components/ui";
import { ContactStatusBadge, EmailStatusBadge, SourceBadge } from "@/components/status";
import { CompanyActions, PeopleFinder, ResearchPanel, type Research } from "./company-client";

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const c = await db.company.findFirst({
    where: { id, userId: user.id },
    include: { contacts: { orderBy: { createdAt: "desc" } }, opportunities: { orderBy: { createdAt: "desc" } } },
  });
  if (!c) notFound();
  const research = c.research as Research | null;

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-gradient-to-br from-brand-500/20 to-violet-500/20 text-lg font-semibold">{c.name[0]?.toUpperCase()}</span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
              {c.website && <a href={c.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-fg">{c.domain ?? c.website} <ExternalLink className="h-3 w-3" /></a>}
              {c.careersUrl && <a href={c.careersUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:underline">Careers page <ExternalLink className="h-3 w-3" /></a>}
              {c.industry && <Badge>{c.industry}</Badge>}
              {c.size && <Badge>{c.size}</Badge>}
              {c.location && <Badge>{c.location}</Badge>}
              <SourceBadge value={c.source} />
            </div>
          </div>
        </div>
        <CompanyActions company={{ id: c.id, name: c.name, domain: c.domain, watchlisted: c.watchlisted, notes: c.notes }} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <ResearchPanel companyId={c.id} research={research} researchedAt={c.researchedAt?.toISOString() ?? null} description={c.description} aiEnabled={env.anthropicConfigured} />
          <Card>
            <CardHeader title={`Contacts (${c.contacts.length})`} description="Recruiters and hiring managers at this company"
              action={c.domain ? <Link href={`/discover?domain=${c.domain}`} className="text-xs font-medium text-brand-600">Search published emails →</Link> : null} />
            {c.contacts.length ? (
              <Table>
                <thead><tr><Th>Name</Th><Th>Email</Th><Th>Status</Th><Th>Source</Th></tr></thead>
                <tbody>
                  {c.contacts.map((p) => (
                    <tr key={p.id} className="hover:bg-panel-2/60">
                      <Td><Link href={`/contacts/${p.id}`} className="font-medium hover:underline">{p.fullName}</Link><p className="text-xs text-muted">{p.title ?? "—"}</p></Td>
                      <Td><span className="font-mono text-xs">{p.email ?? "—"}</span>{p.email && <div className="mt-1"><EmailStatusBadge value={p.emailStatus} /></div>}</Td>
                      <Td><ContactStatusBadge value={p.status} /></Td>
                      <Td><SourceBadge value={p.source} /></Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <EmptyState title="No contacts yet" description="Search published emails at this company or find hiring staff with AI." />
            )}
          </Card>
          <PeopleFinder companyId={c.id} domain={c.domain} aiEnabled={env.anthropicConfigured} hunterEnabled={Boolean(hunterKeyFor(user))} />
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Opportunities" action={<Link href={`/opportunities?company=${encodeURIComponent(c.name)}`} className="text-xs font-medium text-brand-600">Find roles →</Link>} />
            {c.opportunities.length ? (
              <ul className="divide-y divide-line">
                {c.opportunities.map((o) => (
                  <li key={o.id} className="px-5 py-3">
                    <a href={o.url ?? "#"} target="_blank" rel="noreferrer" className="text-sm font-medium hover:underline">{o.title}</a>
                    <p className="text-xs text-muted">{[o.location, o.type].filter(Boolean).join(" · ")}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-sm text-muted">No saved roles for this company yet.</p>
            )}
          </Card>
          {c.notes && (
            <Card className="p-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Notes</p>
              <p className="whitespace-pre-wrap text-sm">{c.notes}</p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
