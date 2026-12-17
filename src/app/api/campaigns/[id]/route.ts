import { db } from "@/lib/db";
import { authed, HttpError, notFound, parseBody } from "@/lib/api";
import { CampaignInput } from "@/lib/campaigns";

export const GET = authed<{ id: string }>(async ({ user, params }) => {
  const c = await db.campaign.findFirst({
    where: { id: params.id, userId: user.id },
    include: {
      contacts: {
        include: {
          contact: { include: { company: { select: { name: true } } } },
          messages: { where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  return c ?? notFound("Campaign");
});

export const PATCH = authed<{ id: string }>(async ({ req, user, params }) => {
  const { contactIds: _ignored, ...body } = await parseBody(req, CampaignInput.partial());
  void _ignored;
  const c = await db.campaign.findFirst({ where: { id: params.id, userId: user.id } });
  if (!c) notFound("Campaign");
  if (c.status === "COMPLETED" || c.status === "CANCELLED") throw new HttpError(400, "This campaign has ended");
  return db.campaign.update({ where: { id: c.id }, data: body });
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  const c = await db.campaign.findFirst({ where: { id: params.id, userId: user.id } });
  if (!c) notFound("Campaign");
  if (c.status === "ACTIVE") throw new HttpError(400, "Pause or cancel the campaign before deleting it");
  await db.emailMessage.updateMany({ where: { campaignId: c.id, status: { in: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED"] } }, data: { status: "CANCELLED" } });
  await db.campaign.delete({ where: { id: c.id } });
  return { ok: true };
});
