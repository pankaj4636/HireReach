"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Ban, Download, Plus, Search, Send, Tag, Trash2, Upload, Users } from "lucide-react";
import { Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, Select, Table, Td, Th } from "@/components/ui";
import { ContactStatusBadge, EmailStatusBadge, SourceBadge } from "@/components/status";
import { ContactFormModal } from "@/components/contact-form";
import { api } from "@/lib/client";

const STATUSES = ["NEW", "QUEUED", "CONTACTED", "REPLIED", "INTERESTED", "INTERVIEW", "REFERRAL", "REJECTED", "DO_NOT_CONTACT"];
const EMAIL_STATUSES = ["VALID", "ACCEPT_ALL", "RISKY", "UNVERIFIED", "UNKNOWN", "INVALID"];

export function ContactsToolbar({ filters, tags }: { filters: Record<string, string>; tags: string[] }) {
  const router = useRouter();
  const [q, setQ] = useState(filters.q ?? "");
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(filters);
    if (v) p.set(k, v);
    else p.delete(k);
    router.push(`/contacts?${p}`);
  };
  return (
    <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
      <form onSubmit={(e) => { e.preventDefault(); set("q", q); }} className="relative w-full lg:max-w-xs">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
        <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, company" />
      </form>
      <div className="flex flex-wrap gap-2">
        <Select className="w-auto" value={filters.status ?? ""} onChange={(e) => set("status", e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ").toLowerCase()}</option>)}
        </Select>
        <Select className="w-auto" value={filters.emailStatus ?? ""} onChange={(e) => set("emailStatus", e.target.value)}>
          <option value="">Any verification</option>
          {EMAIL_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ").toLowerCase()}</option>)}
        </Select>
        {tags.length > 0 && (
          <Select className="w-auto" value={filters.tag ?? ""} onChange={(e) => set("tag", e.target.value)}>
            <option value="">All tags</option>
            {tags.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
        )}
      </div>
      <div className="flex gap-2 lg:ml-auto">
        <a href={`/api/contacts/export?${new URLSearchParams(filters)}`}><Button variant="outline"><Download className="h-4 w-4" /> Export</Button></a>
        <Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4" /> Import CSV</Button>
        <Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add</Button>
      </div>
      <ContactFormModal open={addOpen} onClose={() => setAddOpen(false)} />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}

function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [tag, setTag] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ created: number; updated: number; skipped: number; errors: { row: number; error: string }[] } | null>(null);
  return (
    <Modal open={open} onClose={() => { setResult(null); onClose(); }} title="Import recruiters from CSV"
      description="Columns are matched automatically: name / first name / last name, email, title, company, domain, linkedin, location, notes, tags."
      footer={<Button loading={busy} onClick={async () => {
        const f = file.current?.files?.[0];
        if (!f) return toast.error("Choose a CSV file");
        setBusy(true);
        const form = new FormData();
        form.set("file", f);
        form.set("tag", tag);
        try {
          const r = await api<typeof result>("/api/contacts/import", { form });
          setResult(r);
          toast.success(`Imported ${r!.created} contacts`);
          router.refresh();
        } finally {
          setBusy(false);
        }
      }}>Import</Button>}>
      <div className="space-y-4">
        <Field label="CSV file"><input ref={file} type="file" accept=".csv,text/csv" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-panel-2 file:px-3 file:py-2 file:text-sm" /></Field>
        <Field label="Tag these contacts (optional)"><Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="e.g. career-fair-2026" /></Field>
        <p className="text-xs text-muted">Only import contacts you obtained legitimately. Addresses on your do-not-contact list are flagged automatically.</p>
        {result && (
          <div className="rounded-lg bg-panel-2 p-3 text-sm">
            <p>{result.created} created · {result.updated} updated · {result.skipped} skipped</p>
            {result.errors.slice(0, 8).map((e) => <p key={e.row} className="text-xs text-red-500">Row {e.row}: {e.error}</p>)}
          </div>
        )}
      </div>
    </Modal>
  );
}

interface Row {
  id: string; fullName: string; title: string | null; email: string | null; emailStatus: string; status: string; source: string;
  company: { id: string; name: string } | null; lastContactedAt: string | null; nextFollowUpAt: string | null; tags: string[];
}

export function ContactsTable({ contacts, campaigns }: { contacts: Row[]; campaigns: { id: string; name: string }[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id ?? "new");
  const [busy, setBusy] = useState(false);
  const ids = [...sel];

  async function bulk(action: string, extra: object = {}) {
    setBusy(true);
    try {
      const r = await api<{ count: number }>("/api/contacts/bulk", { body: { action, ids, ...extra } });
      toast.success(`Updated ${r.count} contacts`);
      setSel(new Set());
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  if (!contacts.length)
    return (
      <Card>
        <EmptyState icon={<Users className="h-5 w-5" />} title="No recruiters here yet" description="Discover recruiters at target companies, import a CSV, or save them from the Chrome extension."
          action={<Link href="/discover"><Button>Discover recruiters</Button></Link>} />
      </Card>
    );

  return (
    <Card>
      {sel.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-brand-500/5 px-4 py-2">
          <span className="mr-2 text-sm font-medium">{sel.size} selected</span>
          <Button size="sm" onClick={() => setCampaignOpen(true)}><Send className="h-3.5 w-3.5" /> Add to campaign</Button>
          <Button size="sm" variant="outline" onClick={() => { const t = prompt("Tag name"); if (t) bulk("tag", { tag: t.trim() }); }}><Tag className="h-3.5 w-3.5" /> Tag</Button>
          <Button size="sm" variant="outline" onClick={() => confirm("Add these addresses to your do-not-contact list?") && bulk("dnc")}><Ban className="h-3.5 w-3.5" /> Do not contact</Button>
          <Button size="sm" variant="ghost" loading={busy} onClick={() => confirm(`Delete ${sel.size} contacts and their history?`) && bulk("delete")}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
        </div>
      )}
      <Table>
        <thead>
          <tr>
            <Th className="w-8"><Checkbox checked={sel.size === contacts.length} onChange={(e) => setSel(e.target.checked ? new Set(contacts.map((c) => c.id)) : new Set())} /></Th>
            <Th>Name</Th><Th>Company</Th><Th>Email</Th><Th>Status</Th><Th>Last contacted</Th><Th>Follow-up</Th><Th>Source</Th>
          </tr>
        </thead>
        <tbody>
          {contacts.map((c) => (
            <tr key={c.id} className="hover:bg-panel-2/60">
              <Td><Checkbox checked={sel.has(c.id)} onChange={(e) => { const s = new Set(sel); if (e.target.checked) s.add(c.id); else s.delete(c.id); setSel(s); }} /></Td>
              <Td>
                <Link href={`/contacts/${c.id}`} className="font-medium hover:underline">{c.fullName}</Link>
                <p className="text-xs text-muted">{c.title ?? "—"}</p>
                {c.tags.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{c.tags.map((t) => <Badge key={t} tone="blue">{t}</Badge>)}</div>}
              </Td>
              <Td>{c.company ? <Link href={`/companies/${c.company.id}`} className="hover:underline">{c.company.name}</Link> : <span className="text-muted">—</span>}</Td>
              <Td>{c.email ? <><p className="font-mono text-xs">{c.email}</p><div className="mt-1"><EmailStatusBadge value={c.emailStatus} /></div></> : <span className="text-xs text-muted">No email</span>}</Td>
              <Td><ContactStatusBadge value={c.status} /></Td>
              <Td className="text-xs text-muted">{c.lastContactedAt ? new Date(c.lastContactedAt).toLocaleDateString() : "—"}</Td>
              <Td className="text-xs text-muted">{c.nextFollowUpAt ? new Date(c.nextFollowUpAt).toLocaleDateString() : "—"}</Td>
              <Td><SourceBadge value={c.source} /></Td>
            </tr>
          ))}
        </tbody>
      </Table>

      <Modal open={campaignOpen} onClose={() => setCampaignOpen(false)} title={`Add ${sel.size} contacts to a campaign`}
        footer={<Button loading={busy} onClick={async () => {
          setBusy(true);
          try {
            let id = campaignId;
            if (id === "new") {
              const name = prompt("Campaign name", "New outreach campaign");
              if (!name) return;
              id = (await api<{ id: string }>("/api/campaigns", { body: { name } })).id;
            }
            const r = await api<{ added: number; skipped: { name: string; reason: string }[] }>(`/api/campaigns/${id}/contacts`, { body: { contactIds: ids } });
            toast.success(`Added ${r.added} contacts`);
            if (r.skipped.length) toast.warning(`${r.skipped.length} skipped: ${r.skipped.slice(0, 3).map((s) => `${s.name} (${s.reason})`).join("; ")}`);
            router.push(`/campaigns/${id}`);
          } finally {
            setBusy(false);
          }
        }}>Add to campaign</Button>}>
        <Field label="Campaign">
          <Select value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="new">+ New campaign…</option>
          </Select>
        </Field>
        <p className="mt-3 text-xs text-muted">Contacts without an email, on your do-not-contact list, or already in another running campaign are skipped automatically.</p>
      </Modal>
    </Card>
  );
}
