"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Briefcase, ExternalLink, Plus, Search, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Select } from "@/components/ui";
import { api } from "@/lib/client";

interface Found { title: string; companyName: string; url: string; location: string | null; type: string | null; description: string | null; matchScore: number; matchedSkills: string[]; saved: boolean }
interface Saved { id: string; title: string; companyName: string | null; url: string | null; location: string | null; type: string | null; matchScore: number | null; matchedSkills: string[]; status: string; companyId: string | null }

function Score({ n }: { n: number | null }) {
  if (n == null) return null;
  return <Badge tone={n >= 70 ? "green" : n >= 40 ? "yellow" : "gray"}>{n}% match</Badge>;
}

export function OpportunitiesClient({ aiEnabled, defaults, saved }: { aiEnabled: boolean; defaults: { role: string; location: string; company: string }; saved: Saved[] }) {
  const router = useRouter();
  const [q, setQ] = useState(defaults);
  const [loading, setLoading] = useState(false);
  const [found, setFound] = useState<Found[] | null>(null);

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <form className="grid gap-4 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end" onSubmit={async (e) => {
          e.preventDefault();
          setLoading(true);
          setFound(null);
          try { setFound(await api<Found[]>("/api/opportunities/discover", { body: { role: q.role, location: q.location || undefined, company: q.company || undefined } })); } finally { setLoading(false); }
        }}>
          <Field label="Role"><Input required value={q.role} onChange={(e) => setQ({ ...q, role: e.target.value })} placeholder="Software Engineering Intern" /></Field>
          <Field label="Location"><Input value={q.location} onChange={(e) => setQ({ ...q, location: e.target.value })} placeholder="Anywhere" /></Field>
          <Field label="Company"><Input value={q.company} onChange={(e) => setQ({ ...q, company: e.target.value })} placeholder="Any" /></Field>
          <Button type="submit" loading={loading} disabled={!aiEnabled}><Search className="h-4 w-4" /> Find roles</Button>
        </form>
        {!aiEnabled && <p className="mt-3 text-xs text-muted">Role discovery needs ANTHROPIC_API_KEY on the server. You can still save roles manually from the Chrome extension.</p>}
      </Card>

      {loading && <Card className="p-8 text-center text-sm text-muted">Searching job boards and careers pages…</Card>}
      {found && (
        <Card>
          <CardHeader title={`Found ${found.length} postings`} description="Only postings with a link we actually visited are shown" />
          {found.length === 0 ? <EmptyState title="No live postings found" /> : (
            <ul className="divide-y divide-line">
              {found.map((o) => (
                <li key={o.url} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><p className="font-medium">{o.title}</p><Score n={o.matchScore} /></div>
                    <p className="text-sm text-muted">{[o.companyName, o.location, o.type].filter(Boolean).join(" · ")}</p>
                    {o.matchedSkills.length > 0 && <p className="mt-1 text-xs text-muted">Matches: {o.matchedSkills.join(", ")}</p>}
                    <a href={o.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-brand-600 hover:underline"><ExternalLink className="h-3 w-3" /> View posting</a>
                  </div>
                  <Button size="sm" disabled={o.saved} variant={o.saved ? "secondary" : "primary"} onClick={async () => {
                    await api("/api/opportunities", { body: { title: o.title, companyName: o.companyName, url: o.url, location: o.location, type: o.type, description: o.description, source: "AI web research" } });
                    setFound((f) => f?.map((x) => (x === o ? { ...x, saved: true } : x)) ?? null);
                    toast.success("Saved");
                    router.refresh();
                  }}>{o.saved ? "Saved" : <><Plus className="h-3.5 w-3.5" /> Save</>}</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card>
        <CardHeader title="Saved opportunities" />
        {saved.length === 0 ? <EmptyState icon={<Briefcase className="h-5 w-5" />} title="No saved roles yet" /> : (
          <ul className="divide-y divide-line">
            {saved.map((o) => (
              <li key={o.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {o.url ? <a href={o.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{o.title}</a> : <p className="font-medium">{o.title}</p>}
                    <Score n={o.matchScore} />
                  </div>
                  <p className="text-sm text-muted">{[o.companyName, o.location, o.type].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-2">
                  {o.companyId && <a href={`/companies/${o.companyId}`}><Button size="sm" variant="outline">Find recruiters</Button></a>}
                  <Select className="w-auto" value={o.status} onChange={async (e) => { await api(`/api/opportunities/${o.id}`, { method: "PATCH", body: { status: e.target.value } }); router.refresh(); }}>
                    <option value="saved">Saved</option><option value="applied">Applied</option><option value="archived">Archive</option>
                  </Select>
                  <Button size="icon" variant="ghost" aria-label="Delete" onClick={async () => { await api(`/api/opportunities/${o.id}`, { method: "DELETE" }); router.refresh(); }}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
