"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Search } from "lucide-react";
import { Button, Checkbox, Field, Input, Modal, Textarea } from "@/components/ui";
import { api } from "@/lib/client";

export function CompanyFilters({ q, watchlist }: { q: string; watchlist: boolean }) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const go = (nq: string, w: boolean) => router.push(`/companies?${new URLSearchParams({ ...(nq ? { q: nq } : {}), ...(w ? { watchlist: "1" } : {}) })}`);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <form onSubmit={(e) => { e.preventDefault(); go(text, watchlist); }} className="relative w-full max-w-xs">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
        <Input className="pl-9" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search companies" />
      </form>
      <label className="flex items-center gap-2 text-sm text-muted">
        <Checkbox checked={watchlist} onChange={(e) => go(text, e.target.checked)} /> Watchlist only
      </label>
    </div>
  );
}

export function AddCompanyButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ name: "", domain: "", industry: "", location: "", careersUrl: "", notes: "" });
  const [saving, setSaving] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add company</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add company"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button form="company-form" type="submit" loading={saving}>Save</Button></>}>
        <form id="company-form" className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            const c = await api<{ id: string }>("/api/companies", { body: { ...v, watchlisted: true, domain: v.domain || null, careersUrl: v.careersUrl || null } });
            toast.success("Company saved");
            setOpen(false);
            router.push(`/companies/${c.id}`);
          } finally {
            setSaving(false);
          }
        }}>
          <Field label="Name *"><Input required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label="Website / domain"><Input value={v.domain} onChange={(e) => setV({ ...v, domain: e.target.value })} placeholder="acme.com" /></Field>
          <Field label="Industry"><Input value={v.industry} onChange={(e) => setV({ ...v, industry: e.target.value })} /></Field>
          <Field label="Location"><Input value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} /></Field>
          <Field label="Careers page" className="sm:col-span-2"><Input value={v.careersUrl} onChange={(e) => setV({ ...v, careersUrl: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
        </form>
      </Modal>
    </>
  );
}
