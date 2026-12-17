import { db } from "@/lib/db";
import { limitUser } from "@/lib/ratelimit";
import { authed, HttpError, notFound } from "@/lib/api";
import { generateForCampaignContact } from "@/lib/outreach/engine";
import { composeForContact } from "@/lib/outreach/compose";

export const maxDuration = 120;

export const POST = authed<{ id: string }>(async ({ req, user, params }) => {
  await limitUser(user.id, "aiWrite");
  const m = await db.emailMessage.findFirst({ where: { id: params.id, userId: user.id } });
  if (!m) notFound("Message");
  if (!["DRAFT", "PENDING_APPROVAL", "APPROVED", "FAILED"].includes(m.status)) throw new HttpError(400, "Only unsent emails can be regenerated");
  const body = (await req.json().catch(() => ({}))) as { tone?: string; instructions?: string };
  if (m.campaignContactId && m.kind === "INITIAL") return generateForCampaignContact(user.id, m.campaignContactId, { force: true });
  if (!m.contactId) throw new HttpError(400, "Message has no contact");
  await db.emailMessage.update({ where: { id: m.id }, data: { status: "CANCELLED" } });
  return composeForContact(user.id, { contactId: m.contactId, emailType: "internship_inquiry", tone: body.tone ?? "professional", instructions: body.instructions });
});
