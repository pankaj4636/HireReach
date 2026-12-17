"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FileText, Star, Trash2, UploadCloud } from "lucide-react";
import { Badge, Button, Card, CardHeader, ChipsInput, Field, Input, Textarea } from "@/components/ui";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

export function ResumeUploader({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  async function upload(file: File) {
    if (!/\.(pdf|docx)$/i.test(file.name)) return toast.error("Please upload a PDF or DOCX file");
    if (file.size > 5 * 1024 * 1024) return toast.error("Resume must be under 5 MB");
    setBusy(true);
    const form = new FormData();
    form.set("file", file);
    try {
      const r = await api<{ usedAI: boolean }>("/api/resumes", { form });
      toast.success(r.usedAI ? "Resume parsed: your profile has been updated" : "Resume uploaded (skills detected with keyword matching)");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const f = e.dataTransfer.files[0];
        if (f) upload(f);
      }}
      onClick={() => !busy && input.current?.click()}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-line text-center transition-colors hover:border-brand-500/60 hover:bg-brand-500/5",
        compact ? "px-4 py-6" : "px-6 py-10",
        drag && "border-brand-500 bg-brand-500/5",
      )}
    >
      <input ref={input} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden"
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <UploadCloud className={cn("text-brand-500", busy ? "h-7 w-7 animate-pulse" : "h-7 w-7")} />
      <p className="mt-3 text-sm font-medium">{busy ? "Reading your resume…" : "Drop your resume here, or click to upload"}</p>
      <p className="mt-1 text-xs text-muted">PDF or DOCX, up to 5 MB</p>
    </div>
  );
}

export function ResumeList({ resumes }: { resumes: { id: string; fileName: string; size: number; isPrimary: boolean; createdAt: string }[] }) {
  const router = useRouter();
  if (!resumes.length) return null;
  return (
    <ul className="divide-y divide-line">
      {resumes.map((r) => (
        <li key={r.id} className="flex items-center gap-3 px-5 py-3">
          <FileText className="h-4 w-4 text-muted" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{r.fileName}</p>
            <p className="text-xs text-muted">
              {(r.size / 1024).toFixed(0)} KB · {new Date(r.createdAt).toLocaleDateString()}
            </p>
          </div>
          {r.isPrimary ? (
            <Badge tone="blue">Primary</Badge>
          ) : (
            <Button size="sm" variant="ghost" onClick={async () => { await api(`/api/resumes/${r.id}/primary`, { method: "POST" }); router.refresh(); }}>
              <Star className="h-3.5 w-3.5" /> Make primary
            </Button>
          )}
          <a href={`/api/resumes/${r.id}/download`} target="_blank" className="rounded-lg p-2 text-muted hover:bg-panel-2" aria-label="Download">
            <Download className="h-4 w-4" />
          </a>
          <button
            className="rounded-lg p-2 text-muted hover:bg-panel-2 hover:text-red-500"
            aria-label="Delete"
            onClick={async () => {
              if (!confirm(`Delete ${r.fileName}?`)) return;
              await api(`/api/resumes/${r.id}`, { method: "DELETE" });
              router.refresh();
            }}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export interface ProfileData {
  fullName: string | null;
  headline: string | null;
  summary: string | null;
  location: string | null;
  skills: string[];
  achievements: string[];
  targetRoles: string[];
  preferredLocations: string[];
  industries: string[];
  jobTypes: string[];
  links: { label: string; url: string }[];
  education: { school?: string; degree?: string | null; field?: string | null; start?: string | null; end?: string | null; grade?: string | null }[];
  experience: { company?: string; title?: string; start?: string | null; end?: string | null; highlights?: string[] }[];
  projects: { name?: string; description?: string; tech?: string[]; url?: string | null }[];
}

export function PreferencesForm({ profile, onSaved }: { profile: ProfileData; onSaved?: () => void }) {
  const router = useRouter();
  const [p, setP] = useState(profile);
  const [saving, setSaving] = useState(false);
  const JOB_TYPES = ["internship", "full-time", "part-time", "contract", "remote"];
  return (
    <div className="space-y-4" id="preferences">
      <Field label="Target roles" hint="Used to discover companies and tailor emails. Press Enter after each.">
        <ChipsInput value={p.targetRoles} onChange={(v) => setP({ ...p, targetRoles: v })} placeholder="e.g. Software Development Engineer Intern" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Preferred locations">
          <ChipsInput value={p.preferredLocations} onChange={(v) => setP({ ...p, preferredLocations: v })} placeholder="e.g. Bangalore, Remote" />
        </Field>
        <Field label="Industries">
          <ChipsInput value={p.industries} onChange={(v) => setP({ ...p, industries: v })} placeholder="e.g. Fintech, SaaS" />
        </Field>
      </div>
      <Field label="Job types">
        <div className="flex flex-wrap gap-2">
          {JOB_TYPES.map((t) => (
            <button key={t} type="button"
              onClick={() => setP({ ...p, jobTypes: p.jobTypes.includes(t) ? p.jobTypes.filter((x) => x !== t) : [...p.jobTypes, t] })}
              className={cn("rounded-lg border px-3 py-1.5 text-xs capitalize", p.jobTypes.includes(t) ? "border-brand-500 bg-brand-500/10 text-brand-700 dark:text-brand-300" : "border-line hover:bg-panel-2")}>
              {t}
            </button>
          ))}
        </div>
      </Field>
      <Button
        loading={saving}
        onClick={async () => {
          setSaving(true);
          try {
            await api("/api/profile", { method: "PUT", body: { targetRoles: p.targetRoles, preferredLocations: p.preferredLocations, industries: p.industries, jobTypes: p.jobTypes } });
            toast.success("Preferences saved");
            router.refresh();
            onSaved?.();
          } finally {
            setSaving(false);
          }
        }}
      >
        Save preferences
      </Button>
    </div>
  );
}

export function ProfileEditor({ profile }: { profile: ProfileData }) {
  const router = useRouter();
  const [p, setP] = useState(profile);
  const [saving, setSaving] = useState(false);
  const [linksText, setLinksText] = useState(profile.links.map((l) => `${l.label} | ${l.url}`).join("\n"));

  async function save() {
    setSaving(true);
    try {
      const links = linksText
        .split("\n")
        .map((l) => l.split("|").map((s) => s.trim()))
        .filter(([a, b]) => a && (b || a).startsWith("http"))
        .map(([label, url]) => ({ label: url ? label : "Link", url: url ?? label }));
      await api("/api/profile", {
        method: "PUT",
        body: { fullName: p.fullName, headline: p.headline, summary: p.summary, location: p.location, skills: p.skills, achievements: p.achievements, links },
      });
      toast.success("Profile saved");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Candidate profile" description="Everything the AI may say about you comes from here. Keep it accurate." action={<Button size="sm" onClick={save} loading={saving}>Save</Button>} />
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Full name"><Input value={p.fullName ?? ""} onChange={(e) => setP({ ...p, fullName: e.target.value })} /></Field>
        <Field label="Location"><Input value={p.location ?? ""} onChange={(e) => setP({ ...p, location: e.target.value })} /></Field>
        <Field label="Headline" className="sm:col-span-2"><Input value={p.headline ?? ""} onChange={(e) => setP({ ...p, headline: e.target.value })} placeholder="Final-year CS student focused on backend systems" /></Field>
        <Field label="Summary" className="sm:col-span-2"><Textarea rows={3} value={p.summary ?? ""} onChange={(e) => setP({ ...p, summary: e.target.value })} /></Field>
        <Field label="Skills" className="sm:col-span-2"><ChipsInput value={p.skills} onChange={(v) => setP({ ...p, skills: v })} placeholder="Add a skill" /></Field>
        <Field label="Achievements" className="sm:col-span-2" hint="Only real, verifiable achievements. The AI will only reference these."><ChipsInput value={p.achievements} onChange={(v) => setP({ ...p, achievements: v })} placeholder="e.g. Winner, Smart India Hackathon 2025" /></Field>
        <Field label="Links (one per line: Label | URL)" className="sm:col-span-2"><Textarea rows={3} value={linksText} onChange={(e) => setLinksText(e.target.value)} placeholder={"GitHub | https://github.com/you\nPortfolio | https://you.dev"} /></Field>
      </div>
      <div className="grid gap-6 border-t border-line p-5 lg:grid-cols-3">
        <Section title="Education">
          {p.education.map((e, i) => (
            <Item key={i} title={e.school} sub={[e.degree, e.field].filter(Boolean).join(", ")} meta={[e.start, e.end].filter(Boolean).join(" – ") + (e.grade ? ` · ${e.grade}` : "")} />
          ))}
        </Section>
        <Section title="Experience">
          {p.experience.map((e, i) => (
            <Item key={i} title={`${e.title ?? ""} · ${e.company ?? ""}`} meta={[e.start, e.end].filter(Boolean).join(" – ")} bullets={e.highlights} />
          ))}
        </Section>
        <Section title="Projects">
          {p.projects.map((e, i) => (
            <Item key={i} title={e.name} sub={e.description} meta={e.tech?.join(", ")} />
          ))}
        </Section>
      </div>
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const empty = Array.isArray(children) && children.length === 0;
  return (
    <div>
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h4>
      {empty ? <p className="text-sm text-muted">Nothing extracted yet. Upload your resume.</p> : <div className="space-y-3">{children}</div>}
    </div>
  );
}
function Item({ title, sub, meta, bullets }: { title?: string; sub?: string | null; meta?: string | null; bullets?: string[] }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <p className="text-sm font-medium">{title}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      {meta && <p className="mt-0.5 text-[11px] text-muted">{meta}</p>}
      {bullets && bullets.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-muted">
          {bullets.slice(0, 4).map((b, i) => <li key={i}>{b}</li>)}
        </ul>
      )}
    </div>
  );
}
