import { db } from "@/lib/db";
import { authed, parseBody } from "@/lib/api";
import { CampaignInput } from "@/lib/campaigns";

export const GET = authed(async ({ user }) => {
  const campaigns = await db.campaign.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  const stats = await db.campaignContact.groupBy({
    by: ["campaignId", "status"],
    where: { campaign: { userId: user.id } },
    _count: true,
  });
  return campaigns.map((c) => {
    const s = stats.filter((x) => x.campaignId === c.id);
    const count = (st: string[]) => s.filter((x) => st.includes(x.status)).reduce((a, x) => a + x._count, 0);
    return { ...c, total: count(s.map((x) => x.status)), sent: count(["SENT", "REPLIED", "BOUNCED"]), replied: count(["REPLIED"]) };
  });
});

export const POST = authed(async ({ req, user }) => {
  const { contactIds, ...body } = await parseBody(req, CampaignInput);
  if (body.resumeId === undefined) {
    const primary = await db.resume.findFirst({ where: { userId: user.id, isPrimary: true } });
    body.resumeId = primary?.id ?? null;
  }
  const campaign = await db.campaign.create({ data: { userId: user.id, ...body } });
  if (contactIds?.length) {
    const owned = await db.contact.findMany({ where: { id: { in: contactIds }, userId: user.id }, select: { id: true } });
    await db.campaignContact.createMany({ data: owned.map((c) => ({ campaignId: campaign.id, contactId: c.id })), skipDuplicates: true });
  }
  return campaign;
});
