"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Plus, Sparkles, Star, Trash2, UserPlus, UserSearch } from "lucide-react";
import { Badge, Button, Card, CardHeader, EmptyState, Modal, Textarea } from "@/components/ui";
import { ContactFormModal } from "@/components/contact-form";
import { api } from "@/lib/client";
import { splitName } from "@/lib/utils";

export interface Research {
  summary: string;
  products: string[];
  techStack: string[];
  recentNews: { title: string; url: string }[];
  hiringSignals: string[];
  talkingPoints: string[];
  hiringDepartments: string[];
  sources: { url: string; title: string }[];
}

export function CompanyActions({ company }: { company: { id: string; name: string; domain: string | null; watchlisted: boolean; notes: string | null } }) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notes, setNotes] = useState(company.notes ?? "");
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={async () => { await api(`/api/companies/${company.id}`, { method: "PATCH", body: { watchlisted: !company.watchlisted } }); router.refresh(); }}>
        <Star className={company.watchlisted ? "h-4 w-4 fill-amber-400 text-amber-400" : "h-4 w-4"} /> {company.watchlisted ? "Watching" : "Watch"}
      </Button>
      <Button variant="outline" onClick={() => setNotesOpen(true)}>Notes</Button>
      <Button onClick={() => setAddOpen(true)}><UserPlus className="h-4 w-4" /> Add contact</Button>
      <Button variant="ghost" size="icon" aria-label="Delete company" onClick={async () => {
        if (!confirm(`Delete ${company.name}? Contacts are kept.`)) return;
        await api(`/api/companies/${company.id}`, { method: "DELETE" });
        router.push("/companies");
      }}><Trash2 className="h-4 w-4" /></Button>
      <ContactFormModal open={addOpen} onClose={() => setAddOpen(false)} companyId={company.id} />
      <Modal open={notesOpen} onClose={() => setNotesOpen(false)} title="Company notes"
        footer={<Button onClick={async () => { await api(`/api/companies/${company.id}`, { method: "PATCH", body: { notes } }); setNotesOpen(false); router.refresh(); }}>Save</Button>}>
        <Textarea rows={8} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Modal>
    </div>
  );
}

export function ResearchPanel({ companyId, research, researchedAt, description, aiEnabled }: { companyId: string; research: Research | null; researchedAt: string | null; description: string | null; aiEnabled: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const run = async () => {
    setLoading(true);
    try {
      await api(`/api/companies/${companyId}/research`, { method: "POST" });
      toast.success("Research complete");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };
  return (
    <Card>
      <CardHeader
        title="AI company research"
        description={researchedAt ? `Updated ${new Date(researchedAt).toLocaleDateString()} · used to personalise your emails` : "Research the company before you reach out"}
        action={<Button size="sm" variant={research ? "outline" : "primary"} onClick={run} loading={loading} disabled={!aiEnabled}><Sparkles className="h-3.5 w-3.5" /> {research ? "Refresh" : "Research"}</Button>}
      />
      {loading && <p className="px-5 py-6 text-sm text-muted">Reading the web: products, news, tech stack and hiring signals. This can take a minute…</p>}
      {!loading && !research && <p className="px-5 py-6 text-sm text-muted">{description ?? (aiEnabled ? "No research yet." : "AI research needs ANTHROPIC_API_KEY on the server.")}</p>}
      {!loading && research && (
        <div className="space-y-5 p-5">
          <p className="text-sm leading-relaxed">{research.summary}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <List title="Talking points for your email" items={research.talkingPoints} />
            <List title="Hiring signals" items={research.hiringSignals} />
            <Chips title="Products" items={research.products} />
            <Chips title="Tech stack" items={research.techStack} />
            <Chips title="Departments that hire" items={research.hiringDepartments} />
            {research.recentNews.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Recent news</p>
                <ul className="space-y-1.5">
                  {research.recentNews.map((n) => (
                    <li key={n.url}><a href={n.url} target="_blank" rel="noreferrer" className="text-sm text-brand-600 hover:underline">{n.title}</a></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {research.sources.length > 0 && (
            <details className="text-xs text-muted">
              <summary className="cursor-pointer">Sources ({research.sources.length})</summary>
              <ul className="mt-2 space-y-1">
                {research.sources.map((s) => (
                  <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-fg"><ExternalLink className="h-3 w-3" />{s.title || s.url}</a></li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </Card>
  );
}
function List({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
      <ul className="list-disc space-y-1 pl-4 text-sm">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  );
}
function Chips({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
      <div className="flex flex-wrap gap-1.5">{items.map((i) => <Badge key={i}>{i}</Badge>)}</div>
    </div>
  );
}

interface Person { fullName: string; title: string; sourceUrl: string; saved: boolean }

export function PeopleFinder({ companyId, domain, aiEnabled, hunterEnabled }: { companyId: string; domain: string | null; aiEnabled: boolean; hunterEnabled: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [manual, setManual] = useState<Person | null>(null);

  async function add(p: Person) {
    setBusy(p.fullName);
    try {
      type Found = { email: string | null; confidence?: number; emailStatus?: string; sourceUrls?: string[] };
      let email = null as Found | null;
      if (hunterEnabled && domain) {
        const { firstName, lastName } = splitName(p.fullName);
        if (lastName) email = await api<Found>("/api/discover/find-email", { body: { domain, firstName, lastName }, silent: true }).catch(() => null);
      }
      await api("/api/contacts", {
        body: {
          fullName: p.fullName,
          title: p.title,
          companyId,
          email: email?.email ?? null,
          emailStatus: email?.emailStatus,
          confidence: email?.confidence ?? null,
          source: email?.email ? "HUNTER" : "AI_RESEARCH",
          sourceUrls: [p.sourceUrl, ...(email?.sourceUrls ?? [])],
        },
      });
      toast.success(email?.email ? `Saved ${p.fullName} with a published email` : `Saved ${p.fullName}. No published email found, so add one only if you find it publicly.`);
      setPeople((ps) => ps?.map((x) => (x === p ? { ...x, saved: true } : x)) ?? null);
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Find hiring staff with AI"
        description="Searches public pages for recruiters and hiring managers. Returns names and titles with sources, never guessed emails."
        action={
          <Button size="sm" variant="outline" disabled={!aiEnabled} loading={loading} onClick={async () => {
            setLoading(true);
            try { setPeople(await api<Person[]>("/api/discover/people", { body: { companyId } })); } finally { setLoading(false); }
          }}><UserSearch className="h-3.5 w-3.5" /> Search</Button>
        }
      />
      {people && (people.length === 0 ? (
        <EmptyState title="No publicly listed hiring staff found" />
      ) : (
        <ul className="divide-y divide-line">
          {people.map((p) => (
            <li key={p.fullName} className="flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{p.fullName}</p>
                <p className="text-xs text-muted">{p.title}</p>
                <a href={p.sourceUrl} target="_blank" rel="noreferrer" className="block max-w-md truncate text-[11px] text-brand-600 hover:underline">{p.sourceUrl}</a>
              </div>
              {p.saved ? <Badge tone="green">Saved</Badge> : (
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setManual(p)}>Edit & add</Button>
                  <Button size="sm" loading={busy === p.fullName} onClick={() => add(p)}><Plus className="h-3.5 w-3.5" /> Add</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ))}
      {manual && <ContactFormModal open onClose={() => setManual(null)} companyId={companyId} initial={{ fullName: manual.fullName, title: manual.title, sourceUrl: manual.sourceUrl }} />}
    </Card>
  );
}
