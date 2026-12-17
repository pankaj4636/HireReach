"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Building2, ExternalLink, Globe, Info, Plus, Search, Sparkles, UserSearch } from "lucide-react";
import { Badge, Button, Card, Checkbox, EmptyState, Field, Input, Select, Table, Tabs, Td, Th } from "@/components/ui";
import { EmailStatusBadge, SourceBadge } from "@/components/status";
import { api } from "@/lib/client";

interface FoundContact {
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
  department: string | null;
  seniority: string | null;
  email: string;
  emailStatus: string;
  confidence: number | null;
  linkedinUrl: string | null;
  source: "HUNTER" | "WEBSITE";
  sourceUrls: string[];
  isGeneric: boolean;
  saved: boolean;
}
interface DomainResult {
  domain: string;
  organization: { name: string | null; industry: string | null; description: string | null; headcount: string | null; location: string | null; linkedin: string | null; careersUrl: string | null };
  contacts: FoundContact[];
  notes: string[];
}
interface FoundCompany {
  name: string;
  domain: string | null;
  industry: string | null;
  location: string | null;
  why: string;
  sourceUrl: string;
  source: string;
  saved: boolean;
}

type Tab = "recruiters" | "companies" | "email";

export function DiscoverClient(props: { aiEnabled: boolean; hunterEnabled: boolean; defaultRole: string; defaultLocation: string; defaultIndustry: string; initialDomain: string }) {
  const [tab, setTab] = useState<Tab>(props.initialDomain ? "recruiters" : "companies");
  return (
    <>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "companies", label: <span className="flex items-center gap-2"><Building2 className="h-4 w-4" />Companies</span> },
          { id: "recruiters", label: <span className="flex items-center gap-2"><UserSearch className="h-4 w-4" />Recruiters at a company</span> },
          { id: "email", label: <span className="flex items-center gap-2"><Search className="h-4 w-4" />Find an email</span> },
        ]}
      />
      {!props.hunterEnabled && (
        <div className="mb-5 flex gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-muted">
          <Info className="mt-0.5 h-4 w-4 flex-none text-brand-500" />
          <span>
            Recruiter search currently uses each company&apos;s own public website. Add a free{" "}
            <a href="https://hunter.io" target="_blank" className="text-brand-600 underline">Hunter.io</a> key in{" "}
            <Link href="/settings#integrations" className="text-brand-600 underline">Settings</Link> to search their index of published business emails too.
          </span>
        </div>
      )}
      {tab === "companies" && <CompanyDiscovery {...props} onFindRecruiters={() => setTab("recruiters")} />}
      {tab === "recruiters" && <DomainSearch initialDomain={props.initialDomain} />}
      {tab === "email" && <EmailFinder enabled={props.hunterEnabled} />}
    </>
  );
}

/* ---------------- Companies ---------------- */
function CompanyDiscovery(props: { aiEnabled: boolean; hunterEnabled: boolean; defaultRole: string; defaultLocation: string; defaultIndustry: string; onFindRecruiters: () => void }) {
  const [q, setQ] = useState({ role: props.defaultRole, industry: props.defaultIndustry, location: props.defaultLocation, provider: props.aiEnabled ? "ai" : "hunter" });
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<FoundCompany[] | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResults(null);
    try {
      setResults(await api<FoundCompany[]>("/api/companies/discover", { body: q }));
    } finally {
      setLoading(false);
    }
  }
  async function save(c: FoundCompany) {
    await api("/api/companies", { body: { name: c.name, domain: c.domain, industry: c.industry, location: c.location, description: c.why, watchlisted: true, source: c.source, sourceUrl: c.sourceUrl } });
    setResults((r) => r?.map((x) => (x === c ? { ...x, saved: true } : x)) ?? null);
    toast.success(`${c.name} added to your watchlist`);
  }

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <form onSubmit={search} className="grid gap-4 md:grid-cols-[2fr_1fr_1fr_auto_auto] md:items-end">
          <Field label="Target role"><Input required value={q.role} onChange={(e) => setQ({ ...q, role: e.target.value })} placeholder="Software Development Engineer Intern" /></Field>
          <Field label="Industry"><Input value={q.industry} onChange={(e) => setQ({ ...q, industry: e.target.value })} placeholder="Any" /></Field>
          <Field label="Location"><Input value={q.location} onChange={(e) => setQ({ ...q, location: e.target.value })} placeholder="Anywhere" /></Field>
          <Field label="Source">
            <Select value={q.provider} onChange={(e) => setQ({ ...q, provider: e.target.value })}>
              <option value="ai" disabled={!props.aiEnabled}>AI web research</option>
              <option value="hunter" disabled={!props.hunterEnabled}>Hunter Discover</option>
            </Select>
          </Field>
          <Button type="submit" loading={loading} disabled={!props.aiEnabled && !props.hunterEnabled}>
            <Sparkles className="h-4 w-4" /> Discover
          </Button>
        </form>
        {!props.aiEnabled && !props.hunterEnabled && <p className="mt-3 text-xs text-red-500">Company discovery needs either the AI key on the server or a Hunter.io key in Settings.</p>}
      </Card>

      {loading && (
        <Card className="p-10 text-center text-sm text-muted">
          <Sparkles className="mx-auto mb-3 h-6 w-6 animate-pulse text-brand-500" />
          Researching companies on the web. This usually takes 30–90 seconds…
        </Card>
      )}
      {results && (
        <Card>
          {results.length === 0 ? (
            <EmptyState title="No companies found" description="Try a broader role or remove the location filter." />
          ) : (
            <div className="divide-y divide-line">
              {results.map((c) => (
                <div key={c.name + c.domain} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{c.name}</p>
                      {c.domain && <span className="text-xs text-muted">{c.domain}</span>}
                      {c.industry && <Badge>{c.industry}</Badge>}
                      {c.location && <Badge>{c.location}</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-muted">{c.why}</p>
                    <a href={c.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-brand-600 hover:underline">
                      <ExternalLink className="h-3 w-3" /> Source
                    </a>
                  </div>
                  <div className="flex gap-2">
                    {c.domain && (
                      <Link href={`/discover?domain=${c.domain}`} onClick={props.onFindRecruiters}>
                        <Button variant="outline" size="sm"><UserSearch className="h-3.5 w-3.5" /> Recruiters</Button>
                      </Link>
                    )}
                    <Button size="sm" variant={c.saved ? "secondary" : "primary"} disabled={c.saved} onClick={() => save(c)}>
                      {c.saved ? "Saved" : (<><Plus className="h-3.5 w-3.5" /> Watchlist</>)}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

/* ---------------- Domain search ---------------- */
function DomainSearch({ initialDomain }: { initialDomain: string }) {
  const [domain, setDomain] = useState(initialDomain);
  const [onlyRecruiting, setOnlyRecruiting] = useState(true);
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<DomainResult | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  async function run(d = domain) {
    if (!d) return;
    setLoading(true);
    setRes(null);
    setSelected(new Set());
    try {
      const r = await api<DomainResult>("/api/discover/domain", { body: { domain: d, onlyRecruiting } });
      setRes(r);
      setSelected(new Set(r.contacts.filter((c) => !c.saved && !c.isGeneric).map((c) => c.email)));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (initialDomain) run(initialDomain);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDomain]);

  async function saveSelected() {
    if (!res) return;
    setSaving(true);
    try {
      const contacts = res.contacts
        .filter((c) => selected.has(c.email))
        .map((c) => ({
          fullName: c.fullName,
          firstName: c.firstName,
          lastName: c.lastName,
          title: c.title,
          department: c.department,
          seniority: c.seniority,
          email: c.email,
          emailStatus: c.emailStatus,
          confidence: c.confidence,
          linkedinUrl: c.linkedinUrl,
          source: c.source,
          sourceUrls: c.sourceUrls,
          companyDomain: res.domain,
          companyName: res.organization.name ?? undefined,
        }));
      const r = await api<{ created: number; updated: number }>("/api/contacts/bulk", { body: { action: "save", contacts } });
      toast.success(`Saved ${r.created} new contacts${r.updated ? `, updated ${r.updated}` : ""}`);
      setRes({ ...res, contacts: res.contacts.map((c) => (selected.has(c.email) ? { ...c, saved: true } : c)) });
      setSelected(new Set());
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); run(); }} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Company domain" className="flex-1">
            <div className="relative">
              <Globe className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <Input className="pl-9" required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="stripe.com" />
            </div>
          </Field>
          <label className="flex h-9 items-center gap-2 text-sm text-muted">
            <Checkbox checked={onlyRecruiting} onChange={(e) => setOnlyRecruiting(e.target.checked)} /> Recruiting & hiring roles only
          </label>
          <Button type="submit" loading={loading}><Search className="h-4 w-4" /> Search</Button>
        </form>
      </Card>

      {res && (
        <Card>
          <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">{res.organization.name ?? res.domain}</p>
              <p className="text-xs text-muted">
                {[res.organization.industry, res.organization.headcount && `${res.organization.headcount} employees`, res.organization.location].filter(Boolean).join(" · ") || res.domain}
                {res.organization.careersUrl && (
                  <> · <a className="text-brand-600 hover:underline" href={res.organization.careersUrl} target="_blank" rel="noreferrer">Careers page</a></>
                )}
              </p>
            </div>
            <Button onClick={saveSelected} disabled={!selected.size} loading={saving}>
              <Plus className="h-4 w-4" /> Save {selected.size || ""} to CRM
            </Button>
          </div>
          {res.notes.map((n) => (
            <p key={n} className="border-b border-line bg-amber-500/5 px-5 py-2 text-xs text-amber-700 dark:text-amber-300">{n}</p>
          ))}
          {res.contacts.length === 0 ? (
            <EmptyState title="No published contacts found" description="Try turning off the recruiting filter, or add people manually from the company page." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th className="w-8"><Checkbox checked={selected.size === res.contacts.filter((c) => !c.saved).length && selected.size > 0}
                    onChange={(e) => setSelected(e.target.checked ? new Set(res.contacts.filter((c) => !c.saved).map((c) => c.email)) : new Set())} /></Th>
                  <Th>Name</Th>
                  <Th>Email</Th>
                  <Th>Verification</Th>
                  <Th>Source</Th>
                </tr>
              </thead>
              <tbody>
                {res.contacts.map((c) => (
                  <tr key={c.email} className="hover:bg-panel-2/60">
                    <Td><Checkbox disabled={c.saved} checked={selected.has(c.email)} onChange={(e) => {
                      const s = new Set(selected);
                      if (e.target.checked) s.add(c.email); else s.delete(c.email);
                      setSelected(s);
                    }} /></Td>
                    <Td>
                      <p className="font-medium">{c.fullName}</p>
                      <p className="text-xs text-muted">{c.title ?? (c.isGeneric ? "Shared inbox" : "Title unknown")}</p>
                    </Td>
                    <Td className="font-mono text-xs">{c.email}{c.saved && <Badge tone="green" className="ml-2">In CRM</Badge>}</Td>
                    <Td>
                      <EmailStatusBadge value={c.emailStatus} />
                      {c.confidence != null && <p className="mt-1 text-[11px] text-muted">{c.confidence}% confidence</p>}
                    </Td>
                    <Td>
                      <SourceBadge value={c.source} />
                      <div className="mt-1 flex flex-col">
                        {c.sourceUrls.slice(0, 2).map((u) => (
                          <a key={u} href={u} target="_blank" rel="noreferrer" className="max-w-[220px] truncate text-[11px] text-brand-600 hover:underline">{u.replace(/^https?:\/\//, "")}</a>
                        ))}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}

/* ---------------- Email finder ---------------- */
function EmailFinder({ enabled }: { enabled: boolean }) {
  const [f, setF] = useState({ firstName: "", lastName: "", domain: "", title: "" });
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<{ email: string | null; confidence?: number; emailStatus?: string; sourceUrls?: string[]; position?: string | null; linkedinUrl?: string | null; message?: string } | null>(null);

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setLoading(true);
            setRes(null);
            try {
              setRes(await api("/api/discover/find-email", { body: f }));
            } finally {
              setLoading(false);
            }
          }}
          className="grid gap-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
        >
          <Field label="First name"><Input required value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></Field>
          <Field label="Last name"><Input required value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></Field>
          <Field label="Company domain"><Input required value={f.domain} onChange={(e) => setF({ ...f, domain: e.target.value })} placeholder="acme.com" /></Field>
          <Button type="submit" loading={loading} disabled={!enabled}>Find email</Button>
        </form>
        <p className="mt-3 text-xs text-muted">
          {enabled ? "Looks up the person's published business email in Hunter.io's index. HireReach never guesses addresses." : "Requires a Hunter.io API key (Settings → Integrations)."}
        </p>
      </Card>
      {res && (
        <Card className="p-5">
          {res.email ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="font-mono text-sm">{res.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <EmailStatusBadge value={res.emailStatus} />
                  {res.confidence != null && <Badge>{res.confidence}% confidence</Badge>}
                  {res.position && <Badge>{res.position}</Badge>}
                </div>
                <div className="mt-2 flex flex-col">
                  {res.sourceUrls?.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" className="truncate text-xs text-brand-600 hover:underline">{u}</a>)}
                </div>
              </div>
              <Button
                onClick={async () => {
                  await api("/api/contacts", {
                    body: {
                      fullName: `${f.firstName} ${f.lastName}`,
                      firstName: f.firstName,
                      lastName: f.lastName,
                      email: res.email,
                      title: res.position,
                      emailStatus: res.emailStatus,
                      confidence: res.confidence,
                      linkedinUrl: res.linkedinUrl,
                      source: "HUNTER",
                      sourceUrls: res.sourceUrls,
                      companyDomain: f.domain,
                    },
                  });
                  toast.success("Saved to your CRM");
                }}
              >
                <Plus className="h-4 w-4" /> Save contact
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted">{res.message}</p>
          )}
        </Card>
      )}
    </div>
  );
}
