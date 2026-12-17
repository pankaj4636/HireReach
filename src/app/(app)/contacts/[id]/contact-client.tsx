"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { PenLine, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, ChipsInput, Field, Input, Select, Textarea, Checkbox } from "@/components/ui";
import { api } from "@/lib/client";

const STATUSES = ["NEW", "QUEUED", "CONTACTED", "REPLIED", "INTERESTED", "INTERVIEW", "REFERRAL", "REJECTED", "DO_NOT_CONTACT"];
const TYPES = { internship_inquiry: "Internship inquiry", job_application: "Full-time job inquiry", referral_request: "Referral request", informational: "Informational / networking" };
const TONES = { professional: "Professional", friendly: "Warm & friendly", concise: "Short & direct", enthusiastic: "Enthusiastic", formal: "Formal" };

export function Composer({ contactId, aiEnabled, defaultRole }: { contactId: string; aiEnabled: boolean; defaultRole: string }) {
  const router = useRouter();
  const [o, setO] = useState({ emailType: "internship_inquiry", tone: "professional", targetRole: defaultRole, instructions: "", attachResume: true });
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <CardHeader title="Write an email" description="AI drafts use only your profile and the company research. You review before anything is sent." />
      <div className="grid gap-4 p-5 sm:grid-cols-3">
        <Field label="Email type"><Select value={o.emailType} onChange={(e) => setO({ ...o, emailType: e.target.value })}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Tone"><Select value={o.tone} onChange={(e) => setO({ ...o, tone: e.target.value })}>{Object.entries(TONES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Target role"><Input value={o.targetRole} onChange={(e) => setO({ ...o, targetRole: e.target.value })} /></Field>
        <Field label="Extra instructions (optional)" className="sm:col-span-3"><Input value={o.instructions} onChange={(e) => setO({ ...o, instructions: e.target.value })} placeholder="e.g. mention I'm available from May, keep it under 120 words" /></Field>
        <label className="flex items-center gap-2 text-sm text-muted sm:col-span-3"><Checkbox checked={o.attachResume} onChange={(e) => setO({ ...o, attachResume: e.target.checked })} /> Attach my primary resume</label>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3">
        <Button loading={busy} disabled={!aiEnabled} onClick={async () => {
          setBusy(true);
          try { await api("/api/emails/compose", { body: { contactId, ...o } }); toast.success("Draft ready for review"); router.refresh(); } finally { setBusy(false); }
        }}><Sparkles className="h-4 w-4" /> Generate with AI</Button>
        <Button variant="outline" onClick={async () => {
          await api("/api/emails/compose", { body: { contactId, subject: "", bodyText: " ", attachResume: o.attachResume } });
          router.refresh();
        }}><PenLine className="h-4 w-4" /> Write manually</Button>
        {!aiEnabled && <p className="self-center text-xs text-muted">AI writing needs ANTHROPIC_API_KEY on the server.</p>}
      </div>
    </Card>
  );
}

interface Details {
  id: string; fullName: string; title: string | null; email: string | null; linkedinUrl: string | null; location: string | null; notes: string | null; status: string;
  tags: string[]; nextFollowUpAt: string | null; lastContactedAt: string | null; sourceUrls: string[]; verifiedAt: string | null; mxValid: boolean | null;
}

export function ContactDetailsForm({ contact }: { contact: Details }) {
  const router = useRouter();
  const [c, setC] = useState(contact);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  return (
    <Card>
      <CardHeader title="Details" action={<Button size="sm" loading={saving} onClick={async () => {
        setSaving(true);
        try {
          await api(`/api/contacts/${c.id}`, { method: "PATCH", body: {
            fullName: c.fullName, title: c.title, email: c.email || null, linkedinUrl: c.linkedinUrl, location: c.location, notes: c.notes, status: c.status, tags: c.tags,
            nextFollowUpAt: c.nextFollowUpAt ? new Date(c.nextFollowUpAt).toISOString() : null,
          } });
          toast.success("Saved");
          router.refresh();
        } finally { setSaving(false); }
      }}>Save</Button>} />
      <div className="space-y-4 p-5">
        <Field label="Name"><Input value={c.fullName} onChange={(e) => setC({ ...c, fullName: e.target.value })} /></Field>
        <Field label="Designation"><Input value={c.title ?? ""} onChange={(e) => setC({ ...c, title: e.target.value })} /></Field>
        <Field label="Email" hint={c.verifiedAt ? `Checked ${new Date(c.verifiedAt).toLocaleDateString()}${c.mxValid === false ? " · domain has no mail server" : ""}` : undefined}>
          <div className="flex gap-2">
            <Input value={c.email ?? ""} onChange={(e) => setC({ ...c, email: e.target.value })} />
            <Button variant="outline" size="md" loading={verifying} disabled={!c.email} title="Verify deliverability" onClick={async () => {
              setVerifying(true);
              try { await api(`/api/contacts/${c.id}/verify`, { method: "POST" }); toast.success("Verification updated"); router.refresh(); } finally { setVerifying(false); }
            }}><ShieldCheck className="h-4 w-4" /></Button>
          </div>
        </Field>
        <Field label="Outreach status"><Select value={c.status} onChange={(e) => setC({ ...c, status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ").toLowerCase()}</option>)}</Select></Field>
        <Field label="Follow-up date"><Input type="date" value={c.nextFollowUpAt?.slice(0, 10) ?? ""} onChange={(e) => setC({ ...c, nextFollowUpAt: e.target.value || null })} /></Field>
        <Field label="Last contacted"><p className="text-sm">{c.lastContactedAt ? new Date(c.lastContactedAt).toLocaleString() : "Never"}</p></Field>
        <Field label="Profile URL"><Input value={c.linkedinUrl ?? ""} onChange={(e) => setC({ ...c, linkedinUrl: e.target.value })} /></Field>
        <Field label="Location"><Input value={c.location ?? ""} onChange={(e) => setC({ ...c, location: e.target.value })} /></Field>
        <Field label="Tags"><ChipsInput value={c.tags} onChange={(v) => setC({ ...c, tags: v })} placeholder="Add tag" /></Field>
        <Field label="Notes"><Textarea rows={4} value={c.notes ?? ""} onChange={(e) => setC({ ...c, notes: e.target.value })} /></Field>
        {c.sourceUrls.length > 0 && (
          <Field label="Sources">
            <ul className="space-y-1">{c.sourceUrls.map((u) => <li key={u}><a href={u} target="_blank" rel="noreferrer" className="block truncate text-xs text-brand-600 hover:underline">{u}</a></li>)}</ul>
          </Field>
        )}
        <Button variant="ghost" className="w-full text-red-600" onClick={async () => {
          if (!confirm(`Delete ${c.fullName} and their email history?`)) return;
          await api(`/api/contacts/${c.id}`, { method: "DELETE" });
          router.push("/contacts");
        }}><Trash2 className="h-4 w-4" /> Delete contact</Button>
      </div>
    </Card>
  );
}

export function ActivityTimeline({ items }: { items: { id: string; message: string; createdAt: string }[] }) {
  if (!items.length) return null;
  return (
    <Card>
      <CardHeader title="Activity" />
      <ol className="space-y-3 p-5">
        {items.map((a) => (
          <li key={a.id} className="flex gap-3">
            <span className="mt-1.5 h-2 w-2 flex-none rounded-full bg-brand-500" />
            <div>
              <p className="text-sm">{a.message}</p>
              <p className="text-xs text-muted">{new Date(a.createdAt).toLocaleString()}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
