import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { PageHeader } from "@/components/ui";
import { SettingsClient } from "./settings-client";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ gmail?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [gmail, keys, dnc] = await Promise.all([
    db.gmailAccount.findUnique({ where: { userId: user.id } }),
    db.apiKey.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
    db.doNotContact.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <>
      <PageHeader title="Settings" description="Account, sending limits, integrations and privacy." />
      <SettingsClient
        gmailFlash={sp.gmail ?? null}
        googleConfigured={env.googleConfigured}
        appUrl={env.appUrl}
        user={{ name: user.name ?? "", email: user.email, signature: user.signature ?? "", timezone: user.timezone, dailySendLimit: user.dailySendLimit, hasHunterKey: Boolean(user.hunterApiKeyEnc), serverHunter: Boolean(env.hunterApiKey) }}
        gmail={gmail ? { email: gmail.email, status: gmail.status, lastError: gmail.lastError, lastSyncedAt: gmail.lastSyncedAt?.toISOString() ?? null } : null}
        keys={keys.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, lastUsedAt: k.lastUsedAt?.toISOString() ?? null, createdAt: k.createdAt.toISOString() }))}
        dnc={dnc.map((d) => ({ id: d.id, value: d.value, kind: d.kind, reason: d.reason, createdAt: d.createdAt.toISOString() }))}
      />
    </>
  );
}
