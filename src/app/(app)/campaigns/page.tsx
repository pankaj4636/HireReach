import Link from "next/link";
import { Send } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { CampaignStatusBadge } from "@/components/status";
import { NewCampaignButton } from "./campaign-client";

export const metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  const user = await requireUser();
  const campaigns = await db.campaign.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  const stats = await db.campaignContact.groupBy({ by: ["campaignId", "status"], where: { campaign: { userId: user.id } }, _count: true });
  const pending = await db.emailMessage.groupBy({ by: ["campaignId"], where: { userId: user.id, status: "PENDING_APPROVAL", campaignId: { not: null } }, _count: true });
  const count = (id: string, st?: string[]) => stats.filter((s) => s.campaignId === id && (!st || st.includes(s.status))).reduce((a, s) => a + s._count, 0);

  return (
    <>
      <PageHeader title="Campaigns" description="Group recruiters, generate personalised emails, review them, then send on a schedule." actions={<NewCampaignButton />} />
      <Card>
        {campaigns.length === 0 ? (
          <EmptyState icon={<Send className="h-5 w-5" />} title="No campaigns yet" description="A campaign sends individually written emails to a group of recruiters, with follow-ups that stop when they reply." action={<NewCampaignButton />} />
        ) : (
          <Table>
            <thead><tr><Th>Campaign</Th><Th>Status</Th><Th>Contacts</Th><Th>Needs review</Th><Th>Sent</Th><Th>Replies</Th><Th>Reply rate</Th></tr></thead>
            <tbody>
              {campaigns.map((c) => {
                const sent = count(c.id, ["SENT", "REPLIED", "BOUNCED"]);
                const replied = count(c.id, ["REPLIED"]);
                const p = pending.find((x) => x.campaignId === c.id)?._count ?? 0;
                return (
                  <tr key={c.id} className="hover:bg-panel-2/60">
                    <Td><Link href={`/campaigns/${c.id}`} className="font-medium hover:underline">{c.name}</Link><p className="text-xs text-muted">{c.targetRole ?? "—"}</p></Td>
                    <Td><CampaignStatusBadge value={c.status} /></Td>
                    <Td>{count(c.id)}</Td>
                    <Td>{p ? <span className="font-medium text-amber-600">{p}</span> : "—"}</Td>
                    <Td>{sent}</Td>
                    <Td>{replied}</Td>
                    <Td>{sent ? `${Math.round((100 * replied) / sent)}%` : "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
