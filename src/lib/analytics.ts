import { db } from "./db";

export async function getStats(userId: string) {
  const since = new Date(Date.now() - 30 * 86400_000);
  const [
    contacts,
    verified,
    generated,
    sent,
    replies,
    positive,
    interviews,
    pendingFollowUps,
    pendingApproval,
    companies,
    categories,
    campaigns,
    sentSeries,
    replySeries,
    statusBreakdown,
  ] = await Promise.all([
    db.contact.count({ where: { userId } }),
    db.contact.count({ where: { userId, emailStatus: "VALID" } }),
    db.emailMessage.count({ where: { userId, aiGenerated: true } }),
    db.emailMessage.count({ where: { userId, direction: "OUTBOUND", status: "SENT" } }),
    db.emailThread.count({ where: { userId, hasReply: true } }),
    db.emailThread.count({ where: { userId, category: { in: ["INTERESTED", "INTERVIEW", "REFERRAL"] } } }),
    db.contact.count({ where: { userId, status: "INTERVIEW" } }),
    db.campaignContact.count({ where: { campaign: { userId, status: "ACTIVE" }, status: "SENT", nextFollowUpAt: { not: null } } }),
    db.emailMessage.count({ where: { userId, status: "PENDING_APPROVAL" } }),
    db.company.count({ where: { userId } }),
    db.emailThread.groupBy({ by: ["category"], where: { userId, category: { not: null } }, _count: true }),
    db.campaign.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, name: true, status: true } }),
    db.$queryRaw<{ day: Date; n: bigint }[]>`
      SELECT date_trunc('day', "sentAt") AS day, count(*) AS n FROM "EmailMessage"
      WHERE "userId" = ${userId} AND "direction" = 'OUTBOUND' AND "status" = 'SENT' AND "sentAt" >= ${since}
      GROUP BY 1 ORDER BY 1`,
    db.$queryRaw<{ day: Date; n: bigint }[]>`
      SELECT date_trunc('day', "receivedAt") AS day, count(*) AS n FROM "EmailMessage"
      WHERE "userId" = ${userId} AND "direction" = 'INBOUND' AND "receivedAt" >= ${since}
      GROUP BY 1 ORDER BY 1`,
    db.contact.groupBy({ by: ["status"], where: { userId }, _count: true }),
  ]);

  const campaignPerf = await Promise.all(
    campaigns.map(async (c) => {
      const [s, r] = await Promise.all([
        db.campaignContact.count({ where: { campaignId: c.id, status: { in: ["SENT", "REPLIED", "BOUNCED"] } } }),
        db.campaignContact.count({ where: { campaignId: c.id, status: "REPLIED" } }),
      ]);
      return { ...c, sent: s, replied: r, replyRate: s ? Math.round((100 * r) / s) : 0 };
    }),
  );

  const days: { date: string; sent: number; replies: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    const key = d.toISOString().slice(0, 10);
    days.push({
      date: key.slice(5),
      sent: Number(sentSeries.find((x) => x.day.toISOString().slice(0, 10) === key)?.n ?? 0),
      replies: Number(replySeries.find((x) => x.day.toISOString().slice(0, 10) === key)?.n ?? 0),
    });
  }

  return {
    totals: { contacts, verified, generated, sent, replies, positive, interviews, pendingFollowUps, pendingApproval, companies },
    // share of conversations you started that got a human reply
    replyRate: Math.min(100, Math.round((100 * replies) / Math.max(1, await db.emailThread.count({ where: { userId } })))),
    categories: categories.map((c) => ({ category: c.category!, count: c._count })),
    statusBreakdown: statusBreakdown.map((s) => ({ status: s.status, count: s._count })),
    campaigns: campaignPerf,
    days,
  };
}
