"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCheck, Pause, Play, Plus, Rocket, Settings2, Sparkles, Trash2, XCircle } from "lucide-react";
import { Button, Card, CardHeader, Checkbox, EmptyState, Field, Input, Modal, Select, Switch, Table, Td, Textarea, Th } from "@/components/ui";
import { CampaignContactBadge, CampaignStatusBadge } from "@/components/status";
import { MessageEditor, type EditableMessage } from "@/components/message-editor";
import { api } from "@/lib/client";

const TYPES = { internship_inquiry: "Internship inquiry", job_application: "Full-time job inquiry", referral_request: "Referral request", informational: "Informational / networking" };
const TONES = { professional: "Professional", friendly: "Warm & friendly", concise: "Short & direct", enthusiastic: "Enthusiastic", formal: "Formal" };

export interface CampaignSettings {
  name: string; targetRole: string | null; emailType: string; tone: string; customInstructions: string | null; attachResume: boolean; resumeId: string | null;
  followUpEnabled: boolean; followUpDays: number[]; autoSendFollowUps: boolean; sendWindowStart: number; sendWindowEnd: number; skipWeekends: boolean; dailyLimit: number;
}

function SettingsForm({ v, set, resumes }: { v: CampaignSettings; set: (v: CampaignSettings) => void; resumes: { id: string; fileName: string }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Campaign name" className="sm:col-span-2"><Input required value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} /></Field>
      <Field label="Target role"><Input value={v.targetRole ?? ""} onChange={(e) => set({ ...v, targetRole: e.target.value })} placeholder="SDE Intern" /></Field>
      <Field label="Email type"><Select value={v.emailType} onChange={(e) => set({ ...v, emailType: e.target.value })}>{Object.entries(TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
      <Field label="Tone"><Select value={v.tone} onChange={(e) => set({ ...v, tone: e.target.value })}>{Object.entries(TONES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
      <Field label="Resume to attach">
        <Select value={v.attachResume ? (v.resumeId ?? "") : "none"} onChange={(e) => set({ ...v, attachResume: e.target.value !== "none", resumeId: e.target.value === "none" ? v.resumeId : e.target.value || null })}>
          <option value="none">Don&apos;t attach</option>
          {resumes.map((r) => <option key={r.id} value={r.id}>{r.fileName}</option>)}
        </Select>
      </Field>
      <Field label="Instructions for the AI (optional)" className="sm:col-span-2"><Textarea rows={2} value={v.customInstructions ?? ""} onChange={(e) => set({ ...v, customInstructions: e.target.value })} placeholder="e.g. mention I'm available for a 6-month internship from January" /></Field>
      <Field label="Send window (your timezone)">
        <div className="flex items-center gap-2">
          <Input type="number" min={0} max={23} value={v.sendWindowStart} onChange={(e) => set({ ...v, sendWindowStart: Number(e.target.value) })} />
          <span className="text-muted">to</span>
          <Input type="number" min={1} max={24} value={v.sendWindowEnd} onChange={(e) => set({ ...v, sendWindowEnd: Number(e.target.value) })} />
        </div>
      </Field>
      <Field label="Max emails per day"><Input type="number" min={1} max={200} value={v.dailyLimit} onChange={(e) => set({ ...v, dailyLimit: Number(e.target.value) })} /></Field>
      <div className="sm:col-span-2"><Switch checked={v.skipWeekends} onChange={(b) => set({ ...v, skipWeekends: b })} label="Skip weekends" /></div>
      <div className="space-y-3 rounded-lg border border-line p-4 sm:col-span-2">
        <Switch checked={v.followUpEnabled} onChange={(b) => set({ ...v, followUpEnabled: b })} label="Follow up automatically if there's no reply" />
        {v.followUpEnabled && (
          <>
            <Field label="Follow-up after (days, comma-separated)" hint="E.g. 4, 7 sends follow-up #1 four days after the first email and #2 seven days after that.">
              <Input value={v.followUpDays.join(", ")} onChange={(e) => set({ ...v, followUpDays: e.target.value.split(/[ ,]+/).map(Number).filter((n) => n > 0).slice(0, 5) })} />
            </Field>
            <Switch checked={v.autoSendFollowUps} onChange={(b) => set({ ...v, autoSendFollowUps: b })}
              label={<span>Send follow-ups without asking me <span className="text-muted">(otherwise each follow-up waits for your approval)</span></span>} />
          </>
        )}
      </div>
    </div>
  );
}

const DEFAULTS: CampaignSettings = {
  name: "", targetRole: "", emailType: "internship_inquiry", tone: "professional", customInstructions: "", attachResume: true, resumeId: null,
  followUpEnabled: true, followUpDays: [4, 7], autoSendFollowUps: false, sendWindowStart: 9, sendWindowEnd: 17, skipWeekends: true, dailyLimit: 25,
};

export function NewCampaignButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [resumes, setResumes] = useState<{ id: string; fileName: string; isPrimary: boolean }[]>([]);
  return (
    <>
      <Button onClick={async () => {
        setOpen(true);
        const [r, p] = await Promise.all([
          api<{ id: string; fileName: string; isPrimary: boolean }[]>("/api/resumes"),
          api<{ targetRoles: string[] } | null>("/api/profile"),
        ]);
        setResumes(r);
        setV((x) => ({ ...x, resumeId: r.find((y) => y.isPrimary)?.id ?? null, attachResume: r.length > 0, targetRole: x.targetRole || p?.targetRoles[0] || "" }));
      }}><Plus className="h-4 w-4" /> New campaign</Button>
      <Modal size="lg" open={open} onClose={() => setOpen(false)} title="New campaign"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button form="new-campaign" type="submit" loading={busy}>Create campaign</Button></>}>
        <form id="new-campaign" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const c = await api<{ id: string }>("/api/campaigns", { body: { ...v, targetRole: v.targetRole || null, customInstructions: v.customInstructions || null } });
            router.push(`/campaigns/${c.id}`);
          } finally { setBusy(false); }
        }}>
          <SettingsForm v={v} set={setV} resumes={resumes} />
        </form>
      </Modal>
    </>
  );
}

/* ---------------- Detail ---------------- */

export interface CCRow {
  id: string;
  status: string;
  stoppedReason: string | null;
  followUpsSent: number;
  nextFollowUpAt: string | null;
  contact: { id: string; fullName: string; title: string | null; email: string | null; emailStatus: string; company: string | null };
  messages: EditableMessage[];
}

export interface JobView { id: string; status: string; total: number; done: number; failed: number; lastError: string | null }

export function CampaignDetail({
  campaign, rows, resumes, availableContacts, gmailConnected, aiEnabled, activeJob,
}: {
  campaign: { id: string; status: string } & CampaignSettings;
  rows: CCRow[];
  resumes: { id: string; fileName: string }[];
  availableContacts: { id: string; fullName: string; company: string | null; email: string | null }[];
  gmailConnected: boolean;
  aiEnabled: boolean;
  activeJob: JobView | null;
}) {
  const router = useRouter();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [launchOpen, setLaunchOpen] = useState(false);
  const [settings, setSettings] = useState<CampaignSettings>(campaign);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<"review" | "all">("review");

  const pending = rows.flatMap((r) => r.messages.filter((m) => m.status === "PENDING_APPROVAL"));
  const approved = rows.flatMap((r) => r.messages.filter((m) => m.status === "APPROVED"));
  const toGenerate = rows.filter((r) => r.status === "PENDING").length;
  const ended = ["COMPLETED", "CANCELLED"].includes(campaign.status);
  const reviewItems = useMemo(
    () => rows.flatMap((r) => r.messages.filter((m) => (filter === "review" ? ["PENDING_APPROVAL", "APPROVED", "SCHEDULED", "FAILED"].includes(m.status) : true)).map((m) => ({ row: r, m }))),
    [rows, filter],
  );

  const [job, setJob] = useState<JobView | null>(activeJob);
  const lastSeen = useRef(activeJob ? activeJob.done + activeJob.failed : 0);
  const jobRunning = job !== null && ["QUEUED", "RUNNING"].includes(job.status);

  // Poll the background job; refresh the draft list as new emails land.
  const poll = useCallback(async (id: string) => {
    const { job: j } = await api<{ job: JobView }>(`/api/jobs/${id}`);
    setJob(j);
    const seen = j.done + j.failed;
    if (seen !== lastSeen.current) {
      lastSeen.current = seen;
      router.refresh();
    }
    if (!["QUEUED", "RUNNING"].includes(j.status)) {
      if (j.status === "DONE") toast.success(`${j.done} drafts ready for review${j.failed ? ` · ${j.failed} failed` : ""}`);
      if (j.status === "FAILED") toast.error(`Generation stopped: ${j.lastError ?? "unknown error"}`);
      if (j.failed && j.lastError && j.status === "DONE") toast.error(`Last error: ${j.lastError}`);
      setJob(null);
      router.refresh();
    }
  }, [router]);

  useEffect(() => {
    if (!jobRunning || !job) return;
    const t = setInterval(() => poll(job.id).catch(() => undefined), 2500);
    return () => clearInterval(t);
  }, [jobRunning, job, poll]);

  async function generate() {
    setBusy("gen");
    try {
      const r = await api<{ job: JobView }>(`/api/campaigns/${campaign.id}/generate`, { body: { background: true } });
      lastSeen.current = r.job.done + r.job.failed;
      setJob(r.job);
      toast.success("Writing emails in the background. You can leave this page.");
    } finally {
      setBusy(null);
    }
  }

  async function stopJob() {
    if (!job) return;
    await api(`/api/jobs/${job.id}/cancel`, { body: {} });
    setJob(null);
    toast.success("Stopped. Drafts written so far are kept.");
    router.refresh();
  }

  const progress = jobRunning && job
    ? `Writing personalised emails in the background… ${job.done + job.failed}/${job.total}${job.failed ? ` (${job.failed} failed)` : ""}`
    : null;

  async function status(s: string) {
    setBusy(s);
    try {
      await api(`/api/campaigns/${campaign.id}/status`, { body: { status: s } });
      router.refresh();
    } finally { setBusy(null); }
  }

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{campaign.name}</h1>
            <CampaignStatusBadge value={campaign.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {TYPES[campaign.emailType as keyof typeof TYPES] ?? campaign.emailType} · {campaign.targetRole || "No target role"} · {TONES[campaign.tone as keyof typeof TONES] ?? campaign.tone} ·
            sends {campaign.sendWindowStart}:00–{campaign.sendWindowEnd}:00{campaign.skipWeekends ? " weekdays" : ""} · max {campaign.dailyLimit}/day ·{" "}
            {campaign.followUpEnabled ? `follow-ups after ${campaign.followUpDays.join(" & ")} days${campaign.autoSendFollowUps ? " (auto)" : " (with approval)"}` : "no follow-ups"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!ended && <Button variant="outline" onClick={() => setSettingsOpen(true)}><Settings2 className="h-4 w-4" /> Settings</Button>}
          {!ended && <Button variant="outline" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add contacts</Button>}
          {campaign.status === "ACTIVE" && <Button variant="outline" loading={busy === "PAUSED"} onClick={() => status("PAUSED")}><Pause className="h-4 w-4" /> Pause</Button>}
          {campaign.status === "PAUSED" && <Button loading={busy === "ACTIVE"} onClick={() => status("ACTIVE")}><Play className="h-4 w-4" /> Resume</Button>}
          {campaign.status === "DRAFT" && <Button onClick={() => setLaunchOpen(true)} disabled={!approved.length}><Rocket className="h-4 w-4" /> Launch</Button>}
          {!ended && campaign.status !== "DRAFT" && <Button variant="ghost" loading={busy === "CANCELLED"} onClick={() => confirm("Cancel this campaign? Unsent emails and follow-ups will be cancelled.") && status("CANCELLED")}><XCircle className="h-4 w-4" /> Cancel</Button>}
          {(campaign.status === "DRAFT" || ended) && (
            <Button variant="ghost" size="icon" aria-label="Delete campaign" onClick={async () => {
              if (!confirm("Delete this campaign? Sent email history stays in your CRM.")) return;
              await api(`/api/campaigns/${campaign.id}`, { method: "DELETE" });
              router.push("/campaigns");
            }}><Trash2 className="h-4 w-4" /></Button>
          )}
        </div>
      </div>

      {!gmailConnected && <p className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">Connect Gmail in <a href="/settings#gmail" className="font-medium underline">Settings</a> before launching. You can still generate and review emails.</p>}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["Contacts", rows.length],
          ["To write", toGenerate],
          ["Needs review", pending.length],
          ["Sent", rows.filter((r) => ["SENT", "REPLIED", "BOUNCED"].includes(r.status)).length],
          ["Replied", rows.filter((r) => r.status === "REPLIED").length],
        ].map(([l, n]) => (
          <Card key={l as string} className="p-4"><p className="text-xs text-muted">{l}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{n}</p></Card>
        ))}
      </div>

      {!ended && (toGenerate > 0 || pending.length > 0 || jobRunning) && (
        <Card className="mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <Sparkles className="h-5 w-5 text-brand-500" />
          <div className="flex-1 text-sm">
            {progress ?? (toGenerate > 0 ? `${toGenerate} contacts are waiting for a personalised email.` : `${pending.length} emails are waiting for your review.`)}
          </div>
          {jobRunning && <Button variant="outline" onClick={stopJob}><XCircle className="h-4 w-4" /> Stop</Button>}
          {!jobRunning && toGenerate > 0 && <Button loading={busy === "gen"} disabled={!aiEnabled} onClick={generate}><Sparkles className="h-4 w-4" /> Generate {toGenerate} emails</Button>}
          {pending.length > 0 && (
            <Button variant="outline" loading={busy === "approve"} onClick={async () => {
              const warn = pending.filter((m) => m.groundingWarnings.length).length;
              if (!confirm(`Approve all ${pending.length} emails?${warn ? `\n\n${warn} have warnings you haven't resolved.` : ""}`)) return;
              setBusy("approve");
              try { await api("/api/messages/approve", { body: { ids: pending.map((m) => m.id) } }); toast.success("Approved"); router.refresh(); } finally { setBusy(null); }
            }}><CheckCheck className="h-4 w-4" /> Approve all</Button>
          )}
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Emails</h2>
            <Select className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value as "review" | "all")}>
              <option value="review">Unsent</option>
              <option value="all">All emails</option>
            </Select>
          </div>
          {reviewItems.length === 0 ? (
            <Card><EmptyState title={filter === "review" ? "Nothing to review" : "No emails yet"} description={rows.length ? "Generate emails to review them here." : "Add contacts to this campaign to get started."} /></Card>
          ) : (
            <div className="space-y-4">
              {reviewItems.map(({ row, m }) => (
                <div key={m.id + m.status + m.subject}>
                  <p className="mb-1.5 text-xs text-muted"><b className="text-fg">{row.contact.fullName}</b>{row.contact.company && ` · ${row.contact.company}`}</p>
                  <MessageEditor message={m} compact allowSendNow={campaign.status === "ACTIVE" && m.kind === "FOLLOW_UP" ? true : campaign.status !== "DRAFT"} />
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="xl:col-span-2">
          <Card>
            <CardHeader title={`Contacts (${rows.length})`} />
            {rows.length === 0 ? (
              <EmptyState title="No contacts" action={!ended && <Button size="sm" onClick={() => setAddOpen(true)}><Plus className="h-3.5 w-3.5" /> Add contacts</Button>} />
            ) : (
              <Table>
                <thead><tr><Th>Recruiter</Th><Th>Status</Th><Th></Th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <Td>
                        <a href={`/contacts/${r.contact.id}`} className="font-medium hover:underline">{r.contact.fullName}</a>
                        <p className="text-xs text-muted">{r.contact.company ?? r.contact.email}</p>
                      </Td>
                      <Td>
                        <CampaignContactBadge value={r.status} />
                        {r.followUpsSent > 0 && <p className="mt-1 text-[11px] text-muted">{r.followUpsSent} follow-up{r.followUpsSent > 1 ? "s" : ""} sent</p>}
                        {r.nextFollowUpAt && <p className="mt-1 text-[11px] text-muted">Next follow-up {new Date(r.nextFollowUpAt).toLocaleDateString()}</p>}
                        {r.stoppedReason && <p className="mt-1 max-w-[180px] truncate text-[11px] text-muted" title={r.stoppedReason}>{r.stoppedReason}</p>}
                      </Td>
                      <Td className="text-right">
                        {["PENDING", "DRAFTED", "APPROVED", "FAILED", "SKIPPED"].includes(r.status) && !ended && (
                          <button aria-label="Remove" className="rounded p-1 text-muted hover:text-red-500" onClick={async () => {
                            await api(`/api/campaigns/${campaign.id}/contacts`, { method: "DELETE", body: { campaignContactIds: [r.id] } });
                            router.refresh();
                          }}><Trash2 className="h-3.5 w-3.5" /></button>
                        )}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      </div>

      <Modal size="lg" open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Campaign settings"
        footer={<Button loading={busy === "settings"} onClick={async () => {
          setBusy("settings");
          try { await api(`/api/campaigns/${campaign.id}`, { method: "PATCH", body: { ...settings, targetRole: settings.targetRole || null } }); setSettingsOpen(false); router.refresh(); } finally { setBusy(null); }
        }}>Save settings</Button>}>
        <SettingsForm v={settings} set={setSettings} resumes={resumes} />
      </Modal>

      <AddContactsModal open={addOpen} onClose={() => setAddOpen(false)} campaignId={campaign.id} contacts={availableContacts} />

      <Modal open={launchOpen} onClose={() => setLaunchOpen(false)} title="Launch campaign?"
        footer={<><Button variant="ghost" onClick={() => setLaunchOpen(false)}>Not yet</Button><Button loading={busy === "launch"} disabled={!gmailConnected} onClick={async () => {
          setBusy("launch");
          try {
            const r = await api<{ scheduled: number }>(`/api/campaigns/${campaign.id}/launch`, { method: "POST" });
            toast.success(`${r.scheduled} emails scheduled`);
            setLaunchOpen(false);
            router.refresh();
          } finally { setBusy(null); }
        }}><Rocket className="h-4 w-4" /> Launch & schedule</Button></>}>
        <div className="space-y-3 text-sm">
          <p><b>{approved.length}</b> approved email{approved.length === 1 ? "" : "s"} will be sent from your Gmail between {campaign.sendWindowStart}:00 and {campaign.sendWindowEnd}:00{campaign.skipWeekends ? " on weekdays" : ""}, at most {campaign.dailyLimit} a day, a few minutes apart.</p>
          {pending.length > 0 && <p className="text-amber-600">{pending.length} email{pending.length === 1 ? " is" : "s are"} not approved yet and won&apos;t be sent until you approve them.</p>}
          {campaign.followUpEnabled && <p>Follow-ups: after {campaign.followUpDays.join(" and ")} days without a reply, {campaign.autoSendFollowUps ? "sent automatically" : "drafted for your approval"}. They stop as soon as someone replies.</p>}
          <p className="text-muted">You can pause the campaign at any time.</p>
        </div>
      </Modal>
    </>
  );
}

function AddContactsModal({ open, onClose, campaignId, contacts }: { open: boolean; onClose: () => void; campaignId: string; contacts: { id: string; fullName: string; company: string | null; email: string | null }[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const list = contacts.filter((c) => !q || `${c.fullName} ${c.company} ${c.email}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Modal size="lg" open={open} onClose={onClose} title="Add contacts" description="Only contacts with an email address are listed."
      footer={<Button loading={busy} disabled={!sel.size} onClick={async () => {
        setBusy(true);
        try {
          const r = await api<{ added: number; skipped: { name: string; reason: string }[] }>(`/api/campaigns/${campaignId}/contacts`, { body: { contactIds: [...sel] } });
          toast.success(`Added ${r.added}`);
          if (r.skipped.length) toast.warning(`${r.skipped.length} skipped: ${r.skipped.slice(0, 3).map((s) => `${s.name} (${s.reason})`).join("; ")}`);
          setSel(new Set());
          onClose();
          router.refresh();
        } finally { setBusy(false); }
      }}>Add {sel.size || ""} contacts</Button>}>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" className="mb-3" />
      {list.length === 0 ? <p className="py-6 text-center text-sm text-muted">No more contacts with emails. Discover or import some first.</p> : (
        <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto rounded-lg border border-line">
          <li className="flex items-center gap-3 bg-panel-2 px-3 py-2 text-xs">
            <Checkbox checked={sel.size === list.length} onChange={(e) => setSel(e.target.checked ? new Set(list.map((c) => c.id)) : new Set())} /> Select all ({list.length})
          </li>
          {list.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2">
              <Checkbox checked={sel.has(c.id)} onChange={(e) => { const s = new Set(sel); if (e.target.checked) s.add(c.id); else s.delete(c.id); setSel(s); }} />
              <div className="min-w-0 flex-1"><p className="truncate text-sm">{c.fullName}</p><p className="truncate text-xs text-muted">{c.company ?? ""} · {c.email}</p></div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

