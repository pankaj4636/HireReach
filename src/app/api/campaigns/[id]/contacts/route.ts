import { z } from "zod";
import { db } from "@/lib/db";
import { authed, HttpError, notFound, parseBody } from "@/lib/api";
import { duplicateOutreachReason, isDoNotContact } from "@/lib/outreach/compliance";

const Add = z.object({ contactIds: z.array(z.string()).min(1).max(1000) });
const Remove = z.object({ campaignContactIds: z.array(z.string()).min(1) });

export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  const { contactIds } = await parseBody(req, Add);
  const campaign = await db.campaign.findFirst({ where: { id: params.id, userId: user.id } });
  if (!campaign) notFound("Campaign");
  if (["COMPLETED", "CANCELLED"].includes(campaign.status)) throw new HttpError(400, "This campaign has ended");
  const contacts = await db.contact.findMany({ where: { id: { in: contactIds }, userId: user.id } });
  const skipped: { name: string; reason: string }[] = [];
  let added = 0;
  for (const c of contacts) {
    if (!c.email) {
      skipped.push({ name: c.fullName, reason: "No email address" });
      continue;
    }
    const dnc = c.status === "DO_NOT_CONTACT" ? "On do-not-contact list" : await isDoNotContact(user.id, c.email);
    const dup = dnc ? null : await duplicateOutreachReason(user.id, c.id, campaign.id);
    const reason = dnc ?? dup ?? (c.emailStatus === "INVALID" ? "Email marked invalid" : null);
    if (reason) {
      skipped.push({ name: c.fullName, reason });
      continue;
    }
    const r = await db.campaignContact.createMany({ data: [{ campaignId: campaign.id, contactId: c.id }], skipDuplicates: true });
    added += r.count;
  }
  return { added, skipped };
});

export const DELETE = authed<{ id: string }>(async ({ req, user, params }) => {
  const { campaignContactIds } = await parseBody(req, Remove);
  const campaign = await db.campaign.findFirst({ where: { id: params.id, userId: user.id } });
  if (!campaign) notFound("Campaign");
  await db.emailMessage.updateMany({
    where: { campaignContactId: { in: campaignContactIds }, status: { in: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED"] } },
    data: { status: "CANCELLED" },
  });
  const res = await db.campaignContact.deleteMany({ where: { id: { in: campaignContactIds }, campaignId: campaign.id, status: { notIn: ["SENT", "REPLIED", "BOUNCED"] } } });
  return { removed: res.count };
});
