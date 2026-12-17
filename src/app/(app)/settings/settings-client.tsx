"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Ban, Copy, KeyRound, Mail, Moon, Monitor, Plug, Sun, Trash2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, Field, Input, Textarea } from "@/components/ui";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

const GMAIL_FLASH: Record<string, [string, "success" | "error"]> = {
  connected: ["Gmail connected", "success"],
  denied: ["Gmail access was not granted", "error"],
  scopes: ["Please allow all requested Gmail permissions so HireReach can send and detect replies", "error"],
  no_refresh: ["Google didn't return a refresh token. Remove HireReach from your Google account permissions and try again.", "error"],
  state: ["The Gmail connection expired. Please try again.", "error"],
  error: ["Couldn't connect Gmail. Please try again.", "error"],
  not_configured: ["Google OAuth isn't configured on this server yet (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).", "error"],
};

export function SettingsClient(props: {
  gmailFlash: string | null;
  googleConfigured: boolean;
  appUrl: string;
  user: { name: string; email: string; signature: string; timezone: string; dailySendLimit: number; hasHunterKey: boolean; serverHunter: boolean };
  gmail: { email: string; status: string; lastError: string | null; lastSyncedAt: string | null } | null;
  keys: { id: string; name: string; prefix: string; lastUsedAt: string | null; createdAt: string }[];
  dnc: { id: string; value: string; kind: string; reason: string | null; createdAt: string }[];
}) {
  const router = useRouter();
  useEffect(() => {
    const f = props.gmailFlash && GMAIL_FLASH[props.gmailFlash];
    if (f) toast[f[1]](f[0]);
  }, [props.gmailFlash]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ProfileCard user={props.user} />
      <div className="space-y-6">
        <GmailCard gmail={props.gmail} configured={props.googleConfigured} />
        <AppearanceCard />
      </div>
      <IntegrationsCard hasKey={props.user.hasHunterKey} serverKey={props.user.serverHunter} />
      <ApiKeysCard keys={props.keys} appUrl={props.appUrl} />
      <DncCard dnc={props.dnc} />
      <Card className="border-red-500/30">
        <CardHeader title="Danger zone" description="Permanently delete your account, contacts, emails and resumes." />
        <div className="p-5">
          <Button variant="danger" onClick={async () => {
            if (prompt('Type "DELETE" to permanently delete your account and all data') !== "DELETE") return;
            await api("/api/settings", { method: "DELETE" });
            router.push("/");
          }}><Trash2 className="h-4 w-4" /> Delete account</Button>
        </div>
      </Card>
    </div>
  );
}

function ProfileCard({ user }: { user: { name: string; email: string; signature: string; timezone: string; dailySendLimit: number } }) {
  const router = useRouter();
  const [v, setV] = useState(user);
  const [saving, setSaving] = useState(false);
  const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [user.timezone];
  return (
    <Card>
      <CardHeader title="Account & sending" action={<Button size="sm" loading={saving} onClick={async () => {
        setSaving(true);
        try { await api("/api/settings", { method: "PATCH", body: { name: v.name, signature: v.signature || null, timezone: v.timezone, dailySendLimit: v.dailySendLimit } }); toast.success("Saved"); router.refresh(); } finally { setSaving(false); }
      }}>Save</Button>} />
      <div className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name"><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label="Email"><Input value={v.email} disabled /></Field>
        </div>
        <Field label="Email signature" hint="Appended by the AI to every email it writes."><Textarea rows={4} value={v.signature} onChange={(e) => setV({ ...v, signature: e.target.value })} placeholder={"Priya Sharma\nB.Tech CSE, IIT Delhi '26\ngithub.com/priya"} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Timezone" hint="Send windows use this timezone.">
            <select className="h-9 w-full rounded-lg border border-line bg-panel px-3 text-sm" value={v.timezone} onChange={(e) => setV({ ...v, timezone: e.target.value })}>
              {zones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </Field>
          <Field label="Daily send limit (all campaigns)" hint="Keeps your Gmail in good standing. 20–50 is sensible for a personal account.">
            <Input type="number" min={1} max={150} value={v.dailySendLimit} onChange={(e) => setV({ ...v, dailySendLimit: Number(e.target.value) })} />
          </Field>
        </div>
        <Button variant="outline" size="sm" onClick={() => setV({ ...v, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })}>Use my current timezone</Button>
      </div>
    </Card>
  );
}

function GmailCard({ gmail, configured }: { gmail: { email: string; status: string; lastError: string | null; lastSyncedAt: string | null } | null; configured: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Card id="gmail">
      <CardHeader title="Gmail" description="HireReach sends from your own Gmail and watches those threads for replies. It never reads unrelated mail." />
      <div className="p-5">
        {gmail ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Mail className="h-5 w-5 text-brand-500" />
            <div className="flex-1">
              <p className="text-sm font-medium">{gmail.email}</p>
              <p className="text-xs text-muted">{gmail.lastSyncedAt ? `Last synced ${new Date(gmail.lastSyncedAt).toLocaleString()}` : "Not synced yet"}</p>
              {gmail.status !== "connected" && <p className="mt-1 text-xs text-red-500">Connection problem: {gmail.lastError ?? "please reconnect"}</p>}
            </div>
            <Badge tone={gmail.status === "connected" ? "green" : "red"}>{gmail.status}</Badge>
            {gmail.status !== "connected" && <a href="/api/gmail/connect"><Button size="sm">Reconnect</Button></a>}
            <Button size="sm" variant="outline" loading={busy} onClick={async () => {
              if (!confirm("Disconnect Gmail? Running campaigns will be paused.")) return;
              setBusy(true);
              try { await api("/api/gmail/disconnect", { method: "POST" }); router.refresh(); } finally { setBusy(false); }
            }}>Disconnect</Button>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted">Permissions requested: send email, create drafts, and read messages so replies can be detected.</p>
            <a href="/api/gmail/connect"><Button disabled={!configured}><Plug className="h-4 w-4" /> Connect Gmail</Button></a>
            {!configured && <p className="text-xs text-muted">The server administrator needs to set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.</p>}
          </div>
        )}
      </div>
    </Card>
  );
}

function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return (
    <Card>
      <CardHeader title="Appearance" />
      <div className="flex gap-2 p-5">
        {([["light", Sun, "Light"], ["dark", Moon, "Dark"], ["system", Monitor, "System"]] as const).map(([k, Icon, l]) => (
          <button key={k} onClick={() => setTheme(k)} className={cn("flex flex-1 flex-col items-center gap-2 rounded-xl border p-4 text-sm", m && theme === k ? "border-brand-500 bg-brand-500/5" : "border-line hover:bg-panel-2")}>
            <Icon className="h-5 w-5" />{l}
          </button>
        ))}
      </div>
    </Card>
  );
}

function IntegrationsCard({ hasKey, serverKey }: { hasKey: boolean; serverKey: boolean }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <Card id="integrations">
      <CardHeader title="Contact data provider" description="Hunter.io supplies publicly sourced business emails with their original sources and verification." />
      <div className="space-y-3 p-5">
        <p className="text-sm">
          Status: {hasKey ? <Badge tone="green">Your key is saved</Badge> : serverKey ? <Badge tone="blue">Using the workspace key</Badge> : <Badge>Not connected</Badge>}
        </p>
        <Field label="Hunter.io API key" hint={<>Get a free key at <a className="text-brand-600 underline" href="https://hunter.io/api-keys" target="_blank" rel="noreferrer">hunter.io/api-keys</a>. Stored encrypted.</>}>
          <Input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={hasKey ? "••••••••••••" : "Paste your key"} />
        </Field>
        <div className="flex gap-2">
          <Button size="sm" disabled={!key} loading={saving} onClick={async () => {
            setSaving(true);
            try { await api("/api/settings", { method: "PATCH", body: { hunterApiKey: key } }); setKey(""); toast.success("Key saved"); router.refresh(); } finally { setSaving(false); }
          }}>Save key</Button>
          {hasKey && <Button size="sm" variant="ghost" onClick={async () => { await api("/api/settings", { method: "PATCH", body: { hunterApiKey: null } }); router.refresh(); }}>Remove</Button>}
        </div>
      </div>
    </Card>
  );
}

function ApiKeysCard({ keys, appUrl }: { keys: { id: string; name: string; prefix: string; lastUsedAt: string | null; createdAt: string }[]; appUrl: string }) {
  const router = useRouter();
  const [created, setCreated] = useState<string | null>(null);
  return (
    <Card>
      <CardHeader title="Chrome extension" description="Create a key, then paste it and your HireReach URL into the extension's settings."
        action={<Button size="sm" onClick={async () => { const r = await api<{ key: string }>("/api/api-keys", { body: { name: "Chrome extension" } }); setCreated(r.key); router.refresh(); }}><KeyRound className="h-3.5 w-3.5" /> New key</Button>} />
      <div className="space-y-3 p-5">
        <Field label="HireReach URL"><Input readOnly value={appUrl} /></Field>
        {created && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
            <p className="mb-2 text-xs text-emerald-700 dark:text-emerald-300">Copy this key now. It won&apos;t be shown again.</p>
            <div className="flex gap-2">
              <Input readOnly value={created} className="font-mono text-xs" />
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(created); toast.success("Copied"); }}><Copy className="h-3.5 w-3.5" /></Button>
            </div>
          </div>
        )}
        {keys.length > 0 && (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {keys.map((k) => (
              <li key={k.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="font-mono text-xs">{k.prefix}…</span>
                <span className="flex-1 text-xs text-muted">{k.name} · {k.lastUsedAt ? `used ${new Date(k.lastUsedAt).toLocaleDateString()}` : "never used"}</span>
                <button aria-label="Revoke" className="rounded p-1 text-muted hover:text-red-500" onClick={async () => { await api(`/api/api-keys/${k.id}`, { method: "DELETE" }); router.refresh(); }}><Trash2 className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function DncCard({ dnc }: { dnc: { id: string; value: string; kind: string; reason: string | null; createdAt: string }[] }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  return (
    <Card className="lg:col-span-2">
      <CardHeader title="Do-not-contact list" description="Addresses and domains here are never emailed. People who reply asking to stop are added automatically." />
      <div className="p-5">
        <form className="flex gap-2" onSubmit={async (e) => {
          e.preventDefault();
          await api("/api/dnc", { body: { value, reason: "Added manually" } });
          setValue("");
          toast.success("Added");
          router.refresh();
        }}>
          <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="name@company.com or company.com" />
          <Button type="submit" disabled={value.length < 3}><Ban className="h-4 w-4" /> Block</Button>
        </form>
        {dnc.length > 0 && (
          <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
            {dnc.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <Badge tone={d.kind === "domain" ? "purple" : "gray"}>{d.kind}</Badge>
                <span className="font-mono text-xs">{d.value}</span>
                <span className="flex-1 truncate text-xs text-muted">{d.reason}</span>
                <span className="text-xs text-muted">{new Date(d.createdAt).toLocaleDateString()}</span>
                <button aria-label="Remove" className="rounded p-1 text-muted hover:text-red-500" onClick={async () => {
                  if (!confirm(`Allow emailing ${d.value} again?`)) return;
                  await api(`/api/dnc/${d.id}`, { method: "DELETE" });
                  router.refresh();
                }}><Trash2 className="h-3.5 w-3.5" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
