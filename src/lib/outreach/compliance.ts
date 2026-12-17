import { db } from "../db";
import { emailDomain } from "../utils";

/** Domains that are never treated as a "company" domain for domain-wide blocks. */
const FREEMAIL = new Set(["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "proton.me", "protonmail.com", "aol.com"]);

export async function isDoNotContact(userId: string, email: string): Promise<string | null> {
  const e = email.toLowerCase();
  const d = emailDomain(e);
  const hit = await db.doNotContact.findFirst({ where: { userId, value: { in: [e, d] } } });
  return hit ? `${hit.kind === "domain" ? "Domain" : "Address"} is on your do-not-contact list${hit.reason ? ` (${hit.reason})` : ""}` : null;
}

export async function addDoNotContact(userId: string, value: string, reason?: string) {
  const v = value.trim().toLowerCase();
  const kind = v.includes("@") ? "email" : "domain";
  if (kind === "domain" && FREEMAIL.has(v)) throw new Error("Blocking an entire free-mail provider is not allowed; block the address instead.");
  await db.doNotContact.upsert({
    where: { userId_value: { userId, value: v } },
    create: { userId, value: v, kind, reason },
    update: { reason },
  });
  if (kind === "email") {
    await db.contact.updateMany({ where: { userId, email: v }, data: { status: "DO_NOT_CONTACT", nextFollowUpAt: null } });
  } else {
    await db.contact.updateMany({ where: { userId, email: { endsWith: `@${v}` } }, data: { status: "DO_NOT_CONTACT", nextFollowUpAt: null } });
  }
  // stop anything queued to them
  const contacts = await db.contact.findMany({
    where: { userId, status: "DO_NOT_CONTACT" },
    select: { id: true },
  });
  const ids = contacts.map((c) => c.id);
  await db.emailMessage.updateMany({
    where: { userId, contactId: { in: ids }, status: { in: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED"] } },
    data: { status: "CANCELLED", error: "Do-not-contact" },
  });
  await db.campaignContact.updateMany({
    where: { contactId: { in: ids }, status: { notIn: ["REPLIED", "BOUNCED", "STOPPED"] } },
    data: { status: "STOPPED", stoppedReason: "Do-not-contact", nextFollowUpAt: null },
  });
}

/**
 * Duplicate-outreach guard: refuse a NEW first-touch email if this contact is already in another
 * running campaign or was emailed in the last `days` days.
 */
export async function duplicateOutreachReason(userId: string, contactId: string, campaignId: string | null, days = 30): Promise<string | null> {
  const other = await db.campaignContact.findFirst({
    where: {
      contactId,
      campaignId: campaignId ? { not: campaignId } : undefined,
      campaign: { userId, status: { in: ["ACTIVE", "PAUSED"] } },
      status: { in: ["APPROVED", "SCHEDULED", "SENT"] },
    },
    include: { campaign: { select: { name: true } } },
  });
  if (other) return `Already in active campaign "${other.campaign.name}"`;
  const recent = await db.emailMessage.findFirst({
    where: {
      userId,
      contactId,
      direction: "OUTBOUND",
      status: "SENT",
      kind: "INITIAL",
      sentAt: { gte: new Date(Date.now() - days * 86400_000) },
      campaignId: campaignId ? { not: campaignId } : undefined,
    },
  });
  if (recent) return `Already emailed on ${recent.sentAt?.toDateString()}`;
  return null;
}

/** Count today's sends (user's timezone approximated by rolling 24h) for the account-wide daily cap. */
export async function sentInLast24h(userId: string) {
  return db.emailMessage.count({
    where: { userId, direction: "OUTBOUND", status: "SENT", sentAt: { gte: new Date(Date.now() - 86400_000) } },
  });
}
