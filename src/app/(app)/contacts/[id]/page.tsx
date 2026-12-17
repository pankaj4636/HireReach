import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { Card, CardHeader, Badge } from "@/components/ui";
import { CampaignStatusBadge, ContactStatusBadge, EmailStatusBadge, SourceBadge } from "@/components/status";
import { MessageEditor } from "@/components/message-editor";
import { toEditable } from "@/lib/messages";
import { ContactDetailsForm, Composer, ActivityTimeline } from "./contact-client";

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const c = await db.contact.findFirst({
    where: { id, userId: user.id },
    include: {
      company: true,
      messages: { where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "asc" } },
      campaignContacts: { include: { campaign: { select: { id: true, name: true, status: true } } } },
    },
  });
  if (!c) notFound();
  const activity = await db.activity.findMany({ where: { userId: user.id, contactId: c.id }, orderBy: { createdAt: "desc" }, take: 20 });
  const drafts = c.messages.filter((m) => ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED", "FAILED"].includes(m.status));
  const history = c.messages.filter((m) => ["SENT", "RECEIVED", "SENDING"].includes(m.status));

  return (
    <>
      <Link href="/contacts" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Recruiter CRM</Link>
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{c.fullName}</h1>
          <p className="mt-1 text-sm text-muted">
            {c.title ?? "Title unknown"}
            {c.company && <> at <Link href={`/companies/${c.company.id}`} className="text-fg hover:underline">{c.company.name}</Link></>}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <ContactStatusBadge value={c.status} />
            {c.email && <EmailStatusBadge value={c.emailStatus} />}
            <SourceBadge value={c.source} />
            {c.confidence != null && <Badge>{c.confidence}% confidence</Badge>}
            {c.linkedinUrl && <a href={c.linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-600 hover:underline">Profile <ExternalLink className="h-3 w-3" /></a>}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {c.status !== "DO_NOT_CONTACT" && c.email && <Composer contactId={c.id} aiEnabled={env.anthropicConfigured} defaultRole={(await db.candidateProfile.findUnique({ where: { userId: user.id } }))?.targetRoles[0] ?? ""} />}
          {drafts.map((m) => <MessageEditor key={m.id + m.updatedAt.toISOString()} message={toEditable(m)} />)}
          <Card>
            <CardHeader title="Email history" description="Every message sent and received with this recruiter" />
            {history.length ? (
              <ol className="space-y-4 p-5">
                {history.map((m) => (
                  <li key={m.id} className={`rounded-xl border p-4 ${m.direction === "INBOUND" ? "border-violet-500/30 bg-violet-500/5" : "border-line"}`}>
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Badge tone={m.direction === "INBOUND" ? "purple" : "blue"}>{m.direction === "INBOUND" ? "Received" : m.kind === "FOLLOW_UP" ? `Follow-up #${m.followUpNumber}` : "Sent"}</Badge>
                      {(m.sentAt ?? m.receivedAt)?.toLocaleString()}
                      {m.threadId && <Link href={`/inbox?thread=${m.threadId}`} className="ml-auto text-brand-600 hover:underline">Open conversation</Link>}
                    </div>
                    <p className="text-sm font-medium">{m.subject}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-fg/85">{m.bodyText}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="px-5 py-6 text-sm text-muted">No emails exchanged yet.</p>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <ContactDetailsForm
            contact={{
              id: c.id, fullName: c.fullName, title: c.title, email: c.email, linkedinUrl: c.linkedinUrl, location: c.location, notes: c.notes, status: c.status, tags: c.tags,
              nextFollowUpAt: c.nextFollowUpAt?.toISOString() ?? null, lastContactedAt: c.lastContactedAt?.toISOString() ?? null, sourceUrls: c.sourceUrls,
              verifiedAt: c.verifiedAt?.toISOString() ?? null, mxValid: c.mxValid,
            }}
          />
          {c.campaignContacts.length > 0 && (
            <Card>
              <CardHeader title="Campaigns" />
              <ul className="divide-y divide-line">
                {c.campaignContacts.map((cc) => (
                  <li key={cc.id} className="flex items-center justify-between px-5 py-3">
                    <Link href={`/campaigns/${cc.campaign.id}`} className="text-sm hover:underline">{cc.campaign.name}</Link>
                    <CampaignStatusBadge value={cc.campaign.status} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <ActivityTimeline items={activity.map((a) => ({ id: a.id, message: a.message, createdAt: a.createdAt.toISOString() }))} />
        </div>
      </div>
    </>
  );
}
