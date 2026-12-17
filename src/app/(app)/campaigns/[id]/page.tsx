import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { toEditable } from "@/lib/messages";
import { publicJob } from "@/lib/jobs";
import { CampaignDetail } from "../campaign-client";

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const c = await db.campaign.findFirst({
    where: { id, userId: user.id },
    include: {
      contacts: {
        include: { contact: { include: { company: { select: { name: true } } } }, messages: { where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "asc" } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!c) notFound();
  const inCampaign = new Set(c.contacts.map((x) => x.contactId));
  const [resumes, contacts, gmail, job] = await Promise.all([
    db.resume.findMany({ where: { userId: user.id }, select: { id: true, fileName: true } }),
    db.contact.findMany({ where: { userId: user.id, email: { not: null }, status: { not: "DO_NOT_CONTACT" } }, include: { company: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 2000 }),
    db.gmailAccount.findUnique({ where: { userId: user.id } }),
    db.job.findFirst({
      where: { userId: user.id, kind: "generate_campaign", status: { in: ["QUEUED", "RUNNING"] }, payload: { path: ["campaignId"], equals: id } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const { contacts: ccs, ...campaign } = c;
  return (
    <>
      <Link href="/campaigns" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Campaigns</Link>
      <CampaignDetail
        key={c.updatedAt.toISOString()}
        campaign={campaign}
        resumes={resumes}
        gmailConnected={gmail?.status === "connected"}
        aiEnabled={env.anthropicConfigured}
        activeJob={job ? publicJob(job) : null}
        availableContacts={contacts.filter((x) => !inCampaign.has(x.id)).map((x) => ({ id: x.id, fullName: x.fullName, company: x.company?.name ?? null, email: x.email }))}
        rows={ccs.map((r) => ({
          id: r.id,
          status: r.status,
          stoppedReason: r.stoppedReason,
          followUpsSent: r.followUpsSent,
          nextFollowUpAt: r.nextFollowUpAt?.toISOString() ?? null,
          contact: { id: r.contact.id, fullName: r.contact.fullName, title: r.contact.title, email: r.contact.email, emailStatus: r.contact.emailStatus, company: r.contact.company?.name ?? null },
          messages: r.messages.map(toEditable),
        }))}
      />
    </>
  );
}
