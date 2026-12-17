import type { Campaign, ContactStatus, EmailMessage, ReplyCategory, User } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";
import { HttpError } from "../api";
import { logActivity } from "../activity";
import { generateEmail, type EmailType, type Tone } from "../ai/email";
import { classifyReply } from "../ai/inbox";
import { addressOf, gmailClientFor, header, plainBody, sendGmail, stripQuoted } from "../google";
import { addDoNotContact, duplicateOutreachReason, isDoNotContact, sentInLast24h } from "./compliance";
import { mailerConfigured } from "../mailer";
import { addBusinessAwareDays, dayKey, planSlots, type Window } from "./schedule";
import { log } from "../log";

function windowOf(c: Campaign, user: Pick<User, "timezone">): Window {
  return { start: c.sendWindowStart, end: c.sendWindowEnd, skipWeekends: c.skipWeekends, timezone: user.timezone || "UTC" };
}

/* ------------------------------------------------------------------ */
/* Generation                                                          */
/* ------------------------------------------------------------------ */

/** Generate (or regenerate) the first-touch email for one campaign contact. Result needs user approval. */
export async function generateForCampaignContact(userId: string, campaignContactId: string, opts: { force?: boolean } = {}) {
  const cc = await db.campaignContact.findFirst({
    where: { id: campaignContactId, campaign: { userId } },
    include: { campaign: true, contact: { include: { company: true } } },
  });
  if (!cc) throw new HttpError(404, "Campaign contact not found");
  if (!cc.contact.email) throw new HttpError(400, `${cc.contact.fullName} has no email address`);
  if (["SENT", "REPLIED", "BOUNCED", "SCHEDULED"].includes(cc.status) && !opts.force)
    throw new HttpError(409, "This contact has already been emailed in this campaign");

  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, include: { profile: true } });
  const draft = await generateEmail({
    profile: user.profile,
    senderName: user.name ?? user.email,
    signature: user.signature,
    contact: cc.contact,
    company: cc.contact.company,
    targetRole: cc.campaign.targetRole,
    emailType: cc.campaign.emailType as EmailType,
    tone: cc.campaign.tone as Tone,
    customInstructions: cc.campaign.customInstructions,
    attachResume: cc.campaign.attachResume && Boolean(cc.campaign.resumeId),
  });

  // replace any not-yet-sent initial draft
  await db.emailMessage.updateMany({
    where: { campaignContactId: cc.id, kind: "INITIAL", status: { in: ["DRAFT", "PENDING_APPROVAL", "APPROVED"] } },
    data: { status: "CANCELLED" },
  });
  const msg = await db.emailMessage.create({
    data: {
      userId,
      contactId: cc.contactId,
      campaignId: cc.campaignId,
      campaignContactId: cc.id,
      kind: "INITIAL",
      status: "PENDING_APPROVAL",
      subject: draft.subject,
      bodyText: draft.body,
      toEmail: cc.contact.email,
      attachResume: cc.campaign.attachResume && Boolean(cc.campaign.resumeId),
      resumeId: cc.campaign.resumeId,
      aiGenerated: true,
      groundingWarnings: draft.groundingWarnings,
    },
  });
  await db.campaignContact.update({ where: { id: cc.id }, data: { status: "DRAFTED" } });
  return msg;
}

/* ------------------------------------------------------------------ */
/* Approval & launch                                                   */
/* ------------------------------------------------------------------ */

export async function approveMessages(userId: string, messageIds: string[]) {
  const msgs = await db.emailMessage.findMany({
    where: { id: { in: messageIds }, userId, status: { in: ["PENDING_APPROVAL", "DRAFT"] } },
    include: { campaign: true },
  });
  for (const m of msgs) {
    await db.emailMessage.update({ where: { id: m.id }, data: { status: "APPROVED" } });
    if (m.campaignContactId && m.kind === "INITIAL")
      await db.campaignContact.update({ where: { id: m.campaignContactId }, data: { status: "APPROVED" } });
  }
  // If campaigns are already running, schedule newly approved messages right away.
  const running = new Set(msgs.filter((m) => m.campaign?.status === "ACTIVE").map((m) => m.campaignId!));
  for (const id of running) await scheduleApproved(userId, id);
  return msgs.length;
}

export async function launchCampaign(userId: string, campaignId: string) {
  const campaign = await db.campaign.findFirst({ where: { id: campaignId, userId } });
  if (!campaign) throw new HttpError(404, "Campaign not found");
  const gmail = await db.gmailAccount.findUnique({ where: { userId } });
  if (!gmail || gmail.status !== "connected") throw new HttpError(400, "Connect Gmail before launching a campaign.");
  const approved = await db.emailMessage.count({ where: { campaignId, status: "APPROVED" } });
  if (approved === 0) throw new HttpError(400, "Approve at least one email before launching.");

  const owner = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { emailVerifiedAt: true } });
  if (!owner.emailVerifiedAt && mailerConfigured()) throw new HttpError(403, "Confirm your email address before launching a campaign (check your inbox, or resend from the dashboard).");
  await db.campaign.update({ where: { id: campaignId }, data: { status: "ACTIVE", launchedAt: campaign.launchedAt ?? new Date() } });
  const scheduled = await scheduleApproved(userId, campaignId);
  await logActivity(userId, "campaign.launched", `Launched campaign "${campaign.name}" with ${scheduled} emails scheduled`);
  return scheduled;
}

/** Assign send slots to APPROVED messages of an ACTIVE campaign. */
export async function scheduleApproved(userId: string, campaignId: string) {
  const campaign = await db.campaign.findUniqueOrThrow({ where: { id: campaignId } });
  if (campaign.status !== "ACTIVE") return 0;
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const w = windowOf(campaign, user);
  const approved = await db.emailMessage.findMany({ where: { campaignId, status: "APPROVED" }, orderBy: { createdAt: "asc" } });
  if (!approved.length) return 0;

  // existing scheduled load per day counts against the campaign cap
  const existing = await db.emailMessage.findMany({
    where: { campaignId, status: { in: ["SCHEDULED", "SENT"] }, OR: [{ scheduledFor: { gte: new Date(Date.now() - 86400_000) } }, { sentAt: { gte: new Date(Date.now() - 86400_000) } }] },
    select: { scheduledFor: true, sentAt: true },
  });
  const perDay: Record<string, number> = {};
  for (const e of existing) {
    const d = e.sentAt ?? e.scheduledFor;
    if (d) perDay[dayKey(d, w.timezone)] = (perDay[dayKey(d, w.timezone)] ?? 0) + 1;
  }
  const start = campaign.startAt && campaign.startAt > new Date() ? campaign.startAt : new Date();
  const slots = planSlots(approved.length, start, w, campaign.dailyLimit, perDay);
  for (let i = 0; i < approved.length; i++) {
    const m = approved[i];
    await db.emailMessage.update({ where: { id: m.id }, data: { status: "SCHEDULED", scheduledFor: slots[i] } });
    if (m.campaignContactId && m.kind === "INITIAL")
      await db.campaignContact.update({ where: { id: m.campaignContactId }, data: { status: "SCHEDULED" } });
  }
  await db.contact.updateMany({
    where: { id: { in: approved.map((m) => m.contactId!).filter(Boolean) }, status: "NEW" },
    data: { status: "QUEUED" },
  });
  return approved.length;
}

export async function setCampaignStatus(userId: string, campaignId: string, status: "PAUSED" | "ACTIVE" | "CANCELLED" | "COMPLETED") {
  const c = await db.campaign.findFirst({ where: { id: campaignId, userId } });
  if (!c) throw new HttpError(404, "Campaign not found");
  if (status === "ACTIVE") return launchCampaign(userId, campaignId);
  await db.campaign.update({ where: { id: campaignId }, data: { status } });
  if (status === "PAUSED") {
    // keep drafts, but un-schedule so nothing goes out while paused
    await db.emailMessage.updateMany({ where: { campaignId, status: "SCHEDULED" }, data: { status: "APPROVED", scheduledFor: null } });
  }
  if (status === "CANCELLED" || status === "COMPLETED") {
    await db.emailMessage.updateMany({
      where: { campaignId, status: { in: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED"] } },
      data: { status: "CANCELLED" },
    });
    await db.campaignContact.updateMany({
      where: { campaignId, status: { notIn: ["REPLIED", "BOUNCED", "SENT"] } },
      data: { status: "STOPPED", stoppedReason: `Campaign ${status.toLowerCase()}` },
    });
    await db.campaignContact.updateMany({ where: { campaignId }, data: { nextFollowUpAt: null } });
  }
  await logActivity(userId, "campaign.status", `Campaign "${c.name}" ${status.toLowerCase()}`);
}

/* ------------------------------------------------------------------ */
/* Sending                                                             */
/* ------------------------------------------------------------------ */

export async function sendMessageNow(userId: string, messageId: string): Promise<EmailMessage> {
  const gmail = await db.gmailAccount.findUnique({ where: { userId }, select: { status: true } });
  if (!gmail || gmail.status === "revoked") throw new HttpError(400, "Connect your Gmail account in Settings first.");
  // atomically claim the message so concurrent workers never double-send
  const claimed = await db.emailMessage.updateMany({
    where: { id: messageId, userId, status: { in: ["APPROVED", "SCHEDULED"] } },
    data: { status: "SENDING" },
  });
  if (claimed.count === 0) throw new HttpError(409, "Message is not approved for sending (or is already being sent).");
  const msg = await db.emailMessage.findUniqueOrThrow({
    where: { id: messageId },
    include: { contact: true, thread: true, campaign: true, campaignContact: true },
  });

  const fail = async (error: string, status: "FAILED" | "CANCELLED" = "FAILED") => {
    await db.emailMessage.update({ where: { id: msg.id }, data: { status, error } });
    if (msg.campaignContactId && msg.kind === "INITIAL")
      await db.campaignContact.update({ where: { id: msg.campaignContactId }, data: { status: status === "FAILED" ? "FAILED" : "SKIPPED", stoppedReason: error } });
    throw new HttpError(400, error);
  };

  const to = msg.toEmail ?? msg.contact?.email;
  if (!to) return fail("No recipient email");
  const dnc = await isDoNotContact(userId, to);
  if (dnc) return fail(dnc, "CANCELLED");
  if (msg.contact?.emailStatus === "INVALID") return fail("Recipient email is marked invalid", "CANCELLED");
  if (msg.kind === "INITIAL" && msg.contactId) {
    const dup = await duplicateOutreachReason(userId, msg.contactId, msg.campaignId);
    if (dup) return fail(dup, "CANCELLED");
  }
  if (msg.kind === "FOLLOW_UP" && msg.campaignContact && ["REPLIED", "BOUNCED", "STOPPED"].includes(msg.campaignContact.status))
    return fail("Recipient already replied or was stopped", "CANCELLED");

  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if ((await sentInLast24h(userId)) >= user.dailySendLimit) {
    // not a failure: push back to tomorrow
    await db.emailMessage.update({ where: { id: msg.id }, data: { status: "SCHEDULED", scheduledFor: new Date(Date.now() + 3 * 3600_000) } });
    throw new HttpError(429, `Daily sending limit (${user.dailySendLimit}) reached; rescheduled.`);
  }

  let attachment: { filename: string; mimeType: string; data: Buffer } | null = null;
  if (msg.attachResume && msg.resumeId) {
    const r = await db.resume.findFirst({ where: { id: msg.resumeId, userId } });
    if (r) attachment = { filename: r.fileName, mimeType: r.mimeType, data: Buffer.from(r.data) };
  }

  // threading for follow-ups / replies
  let inReplyTo: string | null = null;
  if (msg.threadId) {
    const last = await db.emailMessage.findFirst({
      where: { threadId: msg.threadId, rfcMessageId: { not: null } },
      orderBy: { createdAt: "desc" },
    });
    inReplyTo = last?.rfcMessageId ?? null;
  }

  try {
    const sent = await sendGmail(
      userId,
      { to, fromName: user.name, subject: msg.subject, text: msg.bodyText, attachment, inReplyTo, references: inReplyTo },
      msg.thread?.gmailThreadId,
    );
    const now = new Date();
    const thread =
      msg.thread ??
      (await db.emailThread.upsert({
        where: { userId_gmailThreadId: { userId, gmailThreadId: sent.threadId } },
        create: { userId, contactId: msg.contactId, gmailThreadId: sent.threadId, subject: msg.subject, lastMessageAt: now },
        update: { lastMessageAt: now },
      }));
    const updated = await db.emailMessage.update({
      where: { id: msg.id },
      data: {
        status: "SENT",
        sentAt: now,
        fromEmail: sent.from,
        gmailMessageId: sent.id,
        gmailThreadId: sent.threadId,
        rfcMessageId: sent.rfcMessageId,
        threadId: thread.id,
        error: null,
      },
    });
    await db.emailThread.update({ where: { id: thread.id }, data: { lastMessageAt: now } });

    if (msg.contactId) {
      await db.contact.update({
        where: { id: msg.contactId },
        data: {
          lastContactedAt: now,
          status: msg.contact && ["NEW", "QUEUED"].includes(msg.contact.status) ? "CONTACTED" : undefined,
        },
      });
    }
    if (msg.campaignContactId && msg.campaign) {
      const cc = msg.campaignContact!;
      const followUpsSent = msg.kind === "FOLLOW_UP" ? cc.followUpsSent + 1 : cc.followUpsSent;
      const days = msg.campaign.followUpDays[followUpsSent];
      const next = msg.campaign.followUpEnabled && days ? addBusinessAwareDays(now, days, windowOf(msg.campaign, user)) : null;
      await db.campaignContact.update({
        where: { id: cc.id },
        data: { status: "SENT", threadId: thread.id, followUpsSent, nextFollowUpAt: next },
      });
      if (msg.contactId) await db.contact.update({ where: { id: msg.contactId }, data: { nextFollowUpAt: next } });
    }
    await logActivity(userId, "email.sent", `Sent "${msg.subject}" to ${to}`, { contactId: msg.contactId });
    return updated;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/invalid_grant|unauthorized|insufficient/i.test(message)) {
      await db.gmailAccount.update({ where: { userId }, data: { status: "error", lastError: message } });
    }
    await db.emailMessage.update({ where: { id: msg.id }, data: { status: "FAILED", error: message.slice(0, 500) } });
    if (msg.campaignContactId && msg.kind === "INITIAL")
      await db.campaignContact.update({ where: { id: msg.campaignContactId }, data: { status: "FAILED", stoppedReason: message.slice(0, 200) } });
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/* Follow-ups                                                          */
/* ------------------------------------------------------------------ */

export async function createFollowUp(campaignContactId: string) {
  const cc = await db.campaignContact.findUniqueOrThrow({
    where: { id: campaignContactId },
    include: { campaign: true, contact: { include: { company: true } } },
  });
  const user = await db.user.findUniqueOrThrow({ where: { id: cc.campaign.userId }, include: { profile: true } });
  const history = await db.emailMessage.findMany({
    where: { campaignContactId: cc.id, direction: "OUTBOUND", status: "SENT" },
    orderBy: { sentAt: "asc" },
  });
  const first = history[0];
  if (!first) return null;
  const n = cc.followUpsSent + 1;

  let subject = first.subject.startsWith("Re:") ? first.subject : `Re: ${first.subject}`;
  let body: string;
  let warnings: string[] = [];
  if (env.anthropicConfigured) {
    const draft = await generateEmail({
      profile: user.profile,
      senderName: user.name ?? user.email,
      signature: user.signature,
      contact: cc.contact,
      company: cc.contact.company,
      targetRole: cc.campaign.targetRole,
      emailType: "follow_up",
      tone: cc.campaign.tone as Tone,
      previousEmails: history.map((h) => ({ subject: h.subject, body: h.bodyText, sentAt: h.sentAt })),
      followUpNumber: n,
    });
    subject = draft.subject.startsWith("Re:") ? draft.subject : subject;
    body = draft.body;
    warnings = draft.groundingWarnings;
  } else {
    const fname = cc.contact.firstName || cc.contact.fullName.split(" ")[0];
    body = `Hi ${fname},\n\nI wanted to follow up on my note below in case it got buried. I'd really appreciate any pointers on ${cc.campaign.targetRole ?? "opportunities"} at ${cc.contact.company?.name ?? "your team"}.\n\nThank you for your time,\n${user.name ?? ""}`;
  }

  const auto = cc.campaign.autoSendFollowUps;
  const msg = await db.emailMessage.create({
    data: {
      userId: user.id,
      contactId: cc.contactId,
      campaignId: cc.campaignId,
      campaignContactId: cc.id,
      threadId: cc.threadId,
      kind: "FOLLOW_UP",
      followUpNumber: n,
      status: auto ? "APPROVED" : "PENDING_APPROVAL",
      subject,
      bodyText: body,
      toEmail: cc.contact.email,
      aiGenerated: env.anthropicConfigured,
      groundingWarnings: warnings,
    },
  });
  await db.campaignContact.update({ where: { id: cc.id }, data: { nextFollowUpAt: null } });
  if (auto) await scheduleApproved(user.id, cc.campaignId);
  await logActivity(user.id, "followup.created", `Follow-up #${n} ${auto ? "scheduled" : "drafted for approval"} for ${cc.contact.fullName}`, {
    contactId: cc.contactId,
  });
  return msg;
}

/* ------------------------------------------------------------------ */
/* Reply sync                                                          */
/* ------------------------------------------------------------------ */

const CATEGORY_TO_STATUS: Partial<Record<ReplyCategory, ContactStatus>> = {
  INTERESTED: "INTERESTED",
  INTERVIEW: "INTERVIEW",
  REFERRAL: "REFERRAL",
  NEEDS_INFO: "REPLIED",
  REJECTED: "REJECTED",
  OTHER: "REPLIED",
  UNSUBSCRIBE: "DO_NOT_CONTACT",
};

export async function syncReplies(userId: string) {
  const { gmail, account } = await gmailClientFor(userId);
  const threads = await db.emailThread.findMany({
    where: { userId, gmailThreadId: { not: null }, status: "open", lastMessageAt: { gte: new Date(Date.now() - 90 * 86400_000) } },
    orderBy: { lastMessageAt: "desc" },
    take: 150,
  });
  let newReplies = 0;
  for (const t of threads) {
    let data;
    try {
      data = (await gmail.users.threads.get({ userId: "me", id: t.gmailThreadId!, format: "full" })).data;
    } catch (e) {
      const status = (e as { code?: number }).code;
      if (status === 404) await db.emailThread.update({ where: { id: t.id }, data: { status: "closed" } });
      continue;
    }
    for (const m of data.messages ?? []) {
      if (!m.id) continue;
      const exists = await db.emailMessage.findUnique({ where: { gmailMessageId: m.id } });
      if (exists) continue;
      const from = header(m, "From");
      const fromAddr = addressOf(from);
      const subject = header(m, "Subject") || t.subject;
      const body = plainBody(m.payload);
      const at = new Date(Number(m.internalDate ?? Date.now()));
      const isOutbound = fromAddr === account.email.toLowerCase();

      await db.emailMessage.create({
        data: {
          userId,
          contactId: t.contactId,
          threadId: t.id,
          direction: isOutbound ? "OUTBOUND" : "INBOUND",
          kind: isOutbound ? "MANUAL" : "REPLY",
          status: isOutbound ? "SENT" : "RECEIVED",
          subject,
          bodyText: isOutbound ? body : stripQuoted(body) || body,
          fromEmail: fromAddr,
          toEmail: addressOf(header(m, "To")),
          gmailMessageId: m.id,
          gmailThreadId: t.gmailThreadId,
          rfcMessageId: header(m, "Message-ID") || null,
          sentAt: isOutbound ? at : null,
          receivedAt: isOutbound ? null : at,
        },
      });
      if (isOutbound) {
        await db.emailThread.update({ where: { id: t.id }, data: { lastMessageAt: at } });
        continue;
      }

      newReplies++;
      const cls = await classifyReply(from, subject, stripQuoted(body) || body, env.anthropicConfigured).catch(() => ({
        category: "OTHER" as ReplyCategory,
        reason: "Classification failed",
      }));
      await applyReply(userId, t.id, t.contactId, fromAddr, cls.category, cls.reason, at);
    }
  }
  await db.gmailAccount.update({ where: { userId }, data: { lastSyncedAt: new Date(), status: "connected", lastError: null } });
  return { threads: threads.length, newReplies };
}

export async function applyReply(
  userId: string,
  threadId: string,
  contactId: string | null,
  fromAddr: string,
  category: ReplyCategory,
  reason: string,
  at: Date,
) {
  const isAuto = category === "OUT_OF_OFFICE";
  await db.emailThread.update({
    where: { id: threadId },
    data: { lastMessageAt: at, unread: true, hasReply: !isAuto, category, categoryReason: reason },
  });

  // Out-of-office does not stop follow-ups; everything else does.
  if (isAuto) return;

  const ccs = await db.campaignContact.findMany({ where: { threadId } });
  const stopStatus = category === "BOUNCE" ? "BOUNCED" : "REPLIED";
  for (const cc of ccs) {
    await db.campaignContact.update({ where: { id: cc.id }, data: { status: stopStatus, nextFollowUpAt: null, stoppedReason: reason } });
    await db.emailMessage.updateMany({
      where: { campaignContactId: cc.id, kind: "FOLLOW_UP", status: { in: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED"] } },
      data: { status: "CANCELLED", error: category === "BOUNCE" ? "Bounced" : "Recipient replied" },
    });
  }
  if (contactId) {
    if (category === "BOUNCE") {
      await db.contact.update({ where: { id: contactId }, data: { emailStatus: "INVALID", nextFollowUpAt: null } });
    } else {
      const status = CATEGORY_TO_STATUS[category];
      await db.contact.update({ where: { id: contactId }, data: { status, nextFollowUpAt: null } });
    }
  }
  if (category === "UNSUBSCRIBE") await addDoNotContact(userId, fromAddr, "Asked not to be contacted");
  await logActivity(userId, "reply.received", `Reply from ${fromAddr} classified as ${category.toLowerCase().replace("_", " ")}`, {
    contactId,
    meta: { category, reason },
  });
}

/* ------------------------------------------------------------------ */
/* Scheduler tick (worker / cron)                                      */
/* ------------------------------------------------------------------ */

export async function tick() {
  // lease so overlapping cron invocations / workers don't double-process
  const got = await db.$queryRaw<{ key: string }[]>`
    INSERT INTO "Lease" ("key", "until") VALUES ('tick', now() + interval '5 minutes')
    ON CONFLICT ("key") DO UPDATE SET "until" = now() + interval '5 minutes' WHERE "Lease"."until" < now()
    RETURNING "key"`;
  if (got.length === 0) return { skipped: true };
  const summary = { sent: 0, failed: 0, followUps: 0, synced: 0, replies: 0 };
  try {
    // 1) send due messages
    const due = await db.emailMessage.findMany({
      where: {
        status: "SCHEDULED",
        scheduledFor: { lte: new Date() },
        OR: [{ campaignId: null }, { campaign: { status: "ACTIVE" } }],
      },
      orderBy: { scheduledFor: "asc" },
      take: 50,
    });
    for (const m of due) {
      try {
        await sendMessageNow(m.userId, m.id);
        summary.sent++;
      } catch (e) {
        summary.failed++;
        log.warn("tick.send_failed", { messageId: m.id, error: (e as Error).message });
      }
    }

    // 2) sync replies before deciding on follow-ups
    const accounts = await db.gmailAccount.findMany({
      where: { status: "connected", OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lte: new Date(Date.now() - 4 * 60_000) } }] },
      take: 25,
    });
    for (const a of accounts) {
      try {
        const r = await syncReplies(a.userId);
        summary.synced++;
        summary.replies += r.newReplies;
      } catch (e) {
        log.warn("tick.sync_failed", { userId: a.userId, error: (e as Error).message });
        await db.gmailAccount.update({ where: { id: a.id }, data: { lastError: (e as Error).message.slice(0, 300), lastSyncedAt: new Date() } });
      }
    }

    // 3) follow-ups that came due
    const followUps = await db.campaignContact.findMany({
      where: {
        status: "SENT",
        nextFollowUpAt: { lte: new Date() },
        campaign: { status: "ACTIVE", followUpEnabled: true },
      },
      take: 25,
    });
    for (const cc of followUps) {
      try {
        await createFollowUp(cc.id);
        summary.followUps++;
      } catch (e) {
        log.warn("tick.followup_failed", { campaignContactId: cc.id, error: (e as Error).message });
        await db.campaignContact.update({ where: { id: cc.id }, data: { nextFollowUpAt: new Date(Date.now() + 3600_000) } });
      }
    }

    // 4) complete campaigns with nothing left to do
    const active = await db.campaign.findMany({ where: { status: "ACTIVE" }, select: { id: true } });
    for (const c of active) {
      const remaining = await db.campaignContact.count({
        where: {
          campaignId: c.id,
          OR: [{ status: { in: ["PENDING", "DRAFTED", "APPROVED", "SCHEDULED"] } }, { status: "SENT", nextFollowUpAt: { not: null } }],
        },
      });
      const pendingMsgs = await db.emailMessage.count({ where: { campaignId: c.id, status: { in: ["PENDING_APPROVAL", "APPROVED", "SCHEDULED", "SENDING"] } } });
      if (remaining === 0 && pendingMsgs === 0) await db.campaign.update({ where: { id: c.id }, data: { status: "COMPLETED" } });
    }
  } finally {
    await db.$executeRaw`UPDATE "Lease" SET "until" = now() WHERE "key" = 'tick'`;
  }
  return summary;
}
